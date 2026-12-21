"use client";
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { DEM_ATTRIBUTION } from "@/lib/dem";
import { DISTRICTS_BY_PROVINCE, PROVINCE_SHAPES } from "@/lib/geo";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import {
  LAND_LAYERS,
  noticeCountLabel,
  noticesForDistrict,
  type LandLayer,
} from "@/lib/exploded-map";
import { FARM_NOTICES, type FarmNotice } from "@/content/farm-notices";
import GovernmentNotices from "@/components/GovernmentNotices";
import DistrictLayerCard from "./DistrictLayerCard";
import type { ProvinceCode } from "@/lib/types";
import { useExplorer } from "@/state/explorer";
import { CAMERA_PRESETS } from "@/scene/camera";
import { MODEL_EXAGGERATION } from "@/scene/relief";
import { useSwipeDown } from "@/lib/useSwipeDown";
import AssemblingOutline from "./AssemblingOutline";
import { useModelScene } from "./useModelScene";
import { IconArrowOut, IconClose, IconDot, IconReframe } from "@/components/ui/icons";
import { canRecordClips, recordOrbit } from "@/scene/clip";
import DISTRICT_STATS from "@/data/district-stats.json";
import SKIN from "../../../public/data/layers/skin.json";
import SOIL_PH from "../../../public/data/layers/soil-ph.json";
import RAIN from "../../../public/data/layers/rain.json";

const EXPLORED_KEY = "asbonge-explored";

/**
 * The Model view: the exploded map of South Africa, its floating labels and
 * the slice dossier. The three.js renderer lives in `src/scene/core.ts`, what
 * is drawn in `src/scene/pieces.ts`, picking in `src/scene/picking.ts` and the
 * depth transforms in `src/scene/depth.ts`; this component keeps them in step
 * with the explorer store and owns the chrome around the canvas.
 */
/** The survey behind the surface; its elevation and rivers are named apart. */
const SKIN_SOURCE = SKIN.source.split(";")[0];
/** What the model is, said on the stage and under every saved clip. */
const SHAPES_NOTE = "Geographic shapes · thematic slices, not measured soil strata";

export default function ModelView({
  onNotice,
  onTerrain,
}: {
  onNotice: (n: FarmNotice) => void;
  onTerrain: () => void;
}) {
  const selected = useExplorer((s) => {
    const kind = s.selection.kind;
    if (kind === "province" || kind === "district" || kind === "layer")
      return s.selection.province;
    if (kind === "notice") {
      const id = s.selection.id;
      return FARM_NOTICES.find((n) => n.id === id)?.province ?? null;
    }
    return null;
  });
  const district = useExplorer((s) =>
    s.selection.kind === "district" || s.selection.kind === "layer"
      ? s.selection.district
      : null,
  );
  const depth = useExplorer((s) => s.depth);
  const peel = useExplorer((s) => s.peel);
  const isolate = useExplorer((s) => s.isolate);
  const hiddenStore = useExplorer((s) => s.hidden);
  const cameraPreset = useExplorer((s) => s.cameraPreset);
  const setDepth = useExplorer((s) => s.setDepth);
  const setPeel = useExplorer((s) => s.setPeel);
  const setHidden = useExplorer((s) => s.setHidden);
  const toggleHidden = useExplorer((s) => s.toggleHidden);
  const setIsolate = useExplorer((s) => s.setIsolate);
  const selectProvince = useExplorer((s) => s.selectProvince);
  const selectDistrict = useExplorer((s) => s.selectDistrict);
  const chooseSlice = (
    province: ProvinceCode,
    id: string,
    slice: LandLayer,
  ) =>
    slice === "opportunity"
      ? selectDistrict(province, id)
      : selectLayer(province, id, slice);

  const [infoOpen, setInfoOpen] = useState(!!district);
  // A first visit: the province names pulse gently, a few times, to show
  // they are the way in. Once anything has been opened, never again.
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    try {
      if (selected) localStorage.setItem(EXPLORED_KEY, "1");
      setFresh(!selected && localStorage.getItem(EXPLORED_KEY) !== "1");
    } catch {
      setFresh(false);
    }
  }, [selected]);
  const [controlsOpen, setControlsOpen] = useState(false);
  // The open slice is part of the place, so a link can carry it: a district
  // on its own opens on Government land, and at=layer:… opens the slice named.
  const layer: LandLayer = useExplorer((s) =>
    s.selection.kind === "layer" ? s.selection.layer : "opportunity",
  );
  const selectLayer = useExplorer((s) => s.selectLayer);
  const scene = useModelScene({ selected, district, depth, peel, layer }, () => {
    setInfoOpen(true);
    setControlsOpen(false);
  });
  const { ready, settled, relief, draped, failed, hover, host: stageHost } = scene;
  const layerMeta = LAND_LAYERS.find((l) => l.id === layer)!;
  const districtShape = selected
    ? DISTRICTS_BY_PROVINCE[selected].find((d) => d.id === district)
    : null;
  const heading = districtShape
    ? "Inside the region."
    : selected
      ? "Pull the province apart."
      : "A country you can open.";
  const announcement = districtShape
    ? `${districtShape.name}, ${layerMeta.name} layer.`
    : selected
      ? `${PROVINCES[selected].name} opened: ${DISTRICTS_BY_PROVINCE[selected].length} districts.`
      : "South Africa: nine provinces.";
  /** The place a saved clip is named and captioned after. */
  const place = districtShape
    ? `${PROVINCES[selected!].name} · ${districtShape.name}`
    : selected
      ? PROVINCES[selected].name
      : "South Africa";
  const notices =
    selected && district
      ? noticesForDistrict(selected, district)
      : FARM_NOTICES.filter((n) => !selected || n.province === selected);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || (!infoOpen && !controlsOpen)) return;
      event.stopImmediatePropagation();
      setInfoOpen(false);
      setControlsOpen(false);
      stageHost.current?.parentElement
        ?.querySelector<HTMLButtonElement>(
          '.anatomy-mobile-dock button[aria-controls="anatomy-layer-details"]',
        )
        ?.focus();
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [infoOpen, controlsOpen, stageHost]);

  const [clip, setClip] = useState<
    { progress: number } | { saved: string } | { error: string } | null
  >(null);
  const recording = clip !== null && "progress" in clip;
  // An open sheet claims part of the stage: frame the model in what is left.
  const { reframe } = scene;
  const framed = useRef(reframe);
  framed.current = reframe;
  useEffect(() => {
    framed.current();
  }, [infoOpen, controlsOpen]);

  const STEP = Math.PI / 12;
  const onStageKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const act: Record<string, () => void> = {
      ArrowLeft: () => scene.orbitBy(-STEP, 0),
      ArrowRight: () => scene.orbitBy(STEP, 0),
      ArrowUp: () => scene.orbitBy(0, -STEP / 2),
      ArrowDown: () => scene.orbitBy(0, STEP / 2),
      "+": () => scene.zoom(0.8),
      "=": () => scene.zoom(0.8),
      "-": () => scene.zoom(1.25),
      "0": () => scene.reframe(),
    };
    const run = act[event.key];
    if (!run || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    run();
  };
  const closeInfo = () => setInfoOpen(false);
  const closeControls = () => setControlsOpen(false);
  const swipeInfo = useSwipeDown(closeInfo);
  const swipeControls = useSwipeDown(closeControls);
  const chooseDistrict = (id: string) => {
    setHidden(new Set());
    setInfoOpen(true);
    setControlsOpen(false);
    // Moving to a neighbour keeps the slice being read, so the card's
    // numbers can travel from one district to the next.
    chooseSlice(selected!, id, layer);
    setPeel(0.82);
  };
  const reliefNote = `Regional relief (~2.3 km grid), vertical scale ×${MODEL_EXAGGERATION} · rivers Natural Earth · ${DEM_ATTRIBUTION}`;
  const slicesNote = `Slices: land cover ${SKIN_SOURCE} (${SKIN.date}); soil pH ${SOIL_PH.source} (${SOIL_PH.date}); rainfall ${RAIN.source} (${RAIN.date}) · each on a grid of about 1.7 km · slab thickness is not soil depth`;
  const saveClip = async () => {
    const engine = scene.core.current;
    if (!engine || recording) return;
    setClip({ progress: 0 });
    try {
      const { blob, name } = await recordOrbit(engine, {
        place,
        // What the frame shows, and whose measurements it is drawn from.
        pivot: scene.pivot(),
        sources: [
          `District boundaries: Code for Germany click_that_hood (${DISTRICT_STATS.boundaries.date}), names updated to current official names`,
          draped && selected ? slicesNote : SHAPES_NOTE,
          ...(relief === "ready" ? [reliefNote] : []),
        ],
        onProgress: (progress) => setClip({ progress }),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setClip({ saved: name });
    } catch (error) {
      setClip({ error: error instanceof Error ? error.message : "the clip could not be made" });
    }
  };

  return (
    <div
      className={`anatomy-stage${fresh ? " is-fresh" : ""}`}
      data-camera={cameraPreset ?? "free"}
      data-settled={settled}
    >
      <div
        ref={scene.host}
        className="anatomy-canvas"
        role="application"
        tabIndex={0}
        onKeyDown={onStageKey}
        aria-roledescription="3D map"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - 0"
        aria-label="Exploded 3D map. Arrow keys turn and tilt it, plus and minus zoom, 0 reframes. Use the named region buttons or the region selector to explore; drag to orbit and pinch to zoom."
      />
      {/* What just happened, for someone who cannot see the scene change. */}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      {recording && (
        <div className="anatomy-loading anatomy-recording" role="status">
          <p>Making your clip… {Math.round(clip.progress * 100)}%</p>
          <progress max={1} value={clip.progress} aria-label="Clip progress" />
        </div>
      )}
      {!ready && !failed && (
        <div className="anatomy-loading">
          <AssemblingOutline />
          <p>Assembling the land…</p>
        </div>
      )}
      {failed && (
        <div className="anatomy-loading">
          <p>3D rendering is unavailable on this device.</p>
          <button onClick={onTerrain}>Open terrain map</button>
          <a href="/outline">Read it as an outline</a>
        </div>
      )}
      {(selected
        ? DISTRICTS_BY_PROVINCE[selected]
        : PROVINCE_SHAPES.map((p) => ({ id: p.code, name: p.name }))
      ).map((p) => (
        <button
          key={p.id}
          ref={(node) => {
            if (node) scene.labels.current.set(p.id, node);
            else scene.labels.current.delete(p.id);
          }}
          className={`anatomy-label ${hover === p.id ? "is-hovered" : ""}`}
          style={{ opacity: 0 }}
          tabIndex={-1}
          onClick={() =>
            selected ? chooseDistrict(p.id) : selectProvince(p.id as ProvinceCode)
          }
        >
          {p.name.replace(/ District$/, "")}
          {/* The count belongs to a district, where it is a fact about one
              place you are choosing between a few. At country scale it
              doubled the height of nine labels already fighting for the
              same space, and the province panel carries the same number. */}
          {selected && (
            <small>{noticeCountLabel(noticesForDistrict(selected, p.id))}</small>
          )}
        </button>
      ))}
      <svg className="anatomy-leaders" aria-hidden="true">
        {LAND_LAYERS.map((l) => (
          <line
            key={l.id}
            ref={(n) => {
              if (n) scene.leaders.current.set(l.id, n);
              else scene.leaders.current.delete(l.id);
            }}
            stroke={l.colour}
            strokeWidth="1"
            style={{ opacity: 0 }}
          />
        ))}
      </svg>
      {LAND_LAYERS.map((l) => (
        <button
          key={l.id}
          ref={(n) => {
            if (n) scene.sliceLabels.current.set(l.id, n);
            else scene.sliceLabels.current.delete(l.id);
          }}
          tabIndex={-1}
          className="anatomy-slice-label"
          aria-pressed={layer === l.id}
          style={{ opacity: 0, borderColor: l.colour }}
          onClick={() => {
            if (selected && district) chooseSlice(selected, district, l.id);
            setInfoOpen(true);
            setControlsOpen(false);
          }}
        >
          <i style={{ background: l.colour }} />
          {l.name}
        </button>
      ))}
      {/* The stage's controls live in one grid laid over the canvas. Each
          has its own area, so they cannot land on one another at any width —
          they used to be positioned one by one, and the tools, the dock and
          the camera switch took turns covering each other. */}
      <div
        className={`anatomy-hud${controlsOpen ? " controls-open" : ""}${
          infoOpen ? " info-open" : ""
        }`}
      >
        <div className="anatomy-breadcrumb">
          <button onClick={() => selectProvince(null)}>South Africa</button>
          {selected && (
            <>
              <span>/</span>
              <button onClick={() => selectDistrict(selected, null)}>
                {PROVINCES[selected].name}
              </button>
            </>
          )}
          {districtShape && (
            <>
              <span>/</span>
              <strong>{districtShape.name.replace(/ District$/, "")}</strong>
            </>
          )}
        </div>
        <div className="anatomy-title">
          {/* Keyed on the words, so each change of level plays the rise again:
              the heading moving is the signal that the scene below has too. */}
          <h2 key={heading} aria-label={heading}>
            {heading.split(" ").map((word, i) => (
              <Fragment key={i}>
                {i > 0 && " "}
                <span className="anatomy-word" aria-hidden>
                  <span style={{ "--i": i } as CSSProperties}>{word}</span>
                </span>
              </Fragment>
            ))}
          </h2>
          <span key={`${heading}-hint`} className="anatomy-hint">
            {districtShape
              ? "Select a floating layer to inspect it."
              : selected
                ? "Choose a district to separate its information layers."
                : "Select a province to lift out its districts."}
          </span>
        </div>
        <div className="anatomy-camera" role="group" aria-label="Camera angle">
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              aria-pressed={cameraPreset === preset.id}
              aria-label={`${preset.label} view`}
              onClick={() => scene.look(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="anatomy-mobile-dock">
          <button className="anatomy-real-terrain" onClick={onTerrain}>
            View real terrain <IconArrowOut />
          </button>
          <button
            className="anatomy-controls-toggle"
            aria-expanded={controlsOpen}
            aria-controls="anatomy-region-controls"
            onClick={() => {
              setControlsOpen(!controlsOpen);
              setInfoOpen(false);
            }}
          >
            Regions & layers
          </button>
          <button
            aria-expanded={infoOpen}
            aria-controls="anatomy-layer-details"
            onClick={() => {
              setInfoOpen(!infoOpen);
              setControlsOpen(false);
            }}
          >
            {infoOpen
              ? <>Close information <IconClose /></>
              : districtShape
                ? "Region information"
                : `Government land · ${notices.length}`}
          </button>
        </div>
        <div className="anatomy-tools">
          <button aria-label="Zoom in" onClick={() => scene.zoom(0.8)}>
            +
          </button>
          <button aria-label="Zoom out" onClick={() => scene.zoom(1.25)}>
            −
          </button>
          <button
            aria-label="Reframe selection"
            onClick={() => scene.reframe()}
          >
            <IconReframe />
          </button>
          <button
            aria-pressed={scene.turning}
            onClick={scene.toggleTurning}
          >
            {scene.turning ? "Pause" : "Orbit"}
          </button>
        </div>
        {infoOpen && (
          <div className="anatomy-dossier" id="anatomy-layer-details">
            <div className="anatomy-dossier-head" {...swipeInfo}>
              <span style={{ color: layerMeta.colour }}>
                <IconDot /> {districtShape ? layerMeta.name : "Government land"}
              </span>
              <button
                onClick={() => setInfoOpen(false)}
                aria-label="Collapse layer information"
              >
                Close <IconClose />
              </button>
            </div>
            <p>
              {districtShape?.name ??
                (selected ? PROVINCES[selected].name : "South Africa")}
            </p>
            {districtShape && layer !== "opportunity" && (
              <DistrictLayerCard
                key={layer}
                district={districtShape.id}
                layer={layer}
              />
            )}
            {districtShape && (
              <p className="anatomy-slice-note">{layerMeta.description}</p>
            )}
            {(!districtShape || layer === "opportunity") && (
              <GovernmentNotices
                key={`${selected}-${district}`}
                notices={notices}
                onSelect={onNotice}
              />
            )}
            {districtShape && layer !== "opportunity" && (
              <button className="anatomy-terrain-link" onClick={onTerrain}>
                Inspect real terrain & data <IconArrowOut />
              </button>
            )}
            {districtShape && (
              <button
                className="anatomy-isolate"
                aria-pressed={isolate}
                onClick={() => setIsolate(!isolate)}
              >
                {isolate ? "Show surrounding land" : "Isolate this district"}
              </button>
            )}
          </div>
        )}
        <div
          className={`anatomy-console ${controlsOpen ? "is-open" : ""}`}
          id="anatomy-region-controls"
        >
          <div className="anatomy-controls-heading" {...swipeControls}>
            <strong>Regions & layers</strong>
            <button
              onClick={() => setControlsOpen(false)}
              aria-label="Close region controls"
            >
              Close <IconClose />
            </button>
          </div>
          <div className="anatomy-select">
            <label>
              REGION
              <select
                aria-label="Select province to explode"
                value={selected ?? ""}
                onChange={(e) =>
                  selectProvince((e.target.value || null) as ProvinceCode | null)
                }
              >
                <option value="">South Africa</option>
                {PROVINCE_ORDER.map((code) => (
                  <option key={code} value={code}>
                    {PROVINCES[code].name}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <label>
                DISTRICT
                <select
                  aria-label="Select district to peel"
                  value={district ?? ""}
                  onChange={(e) =>
                    e.target.value
                      ? chooseDistrict(e.target.value)
                      : selectDistrict(selected, null)
                  }
                >
                  <option value="">All districts</option>
                  {DISTRICTS_BY_PROVINCE[selected].map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label className="anatomy-slider">
            <span>
              Separate regions <b>{Math.round(depth * 100)}%</b>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={depth}
              disabled={!selected}
              onChange={(e) => setDepth(Number(e.target.value))}
            />
          </label>
          {district && (
            <label className="anatomy-slider">
              <span>
                Peel layers <b>{Math.round(peel * 100)}%</b>
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={peel}
                onChange={(e) => setPeel(Number(e.target.value))}
              />
            </label>
          )}
          {district && (
            <div className="anatomy-layer-switches">
              {LAND_LAYERS.map((l) => (
                <button
                  key={l.id}
                  aria-pressed={!hiddenStore.has(l.id)}
                  aria-label={l.name}
                  onClick={() => toggleHidden(l.id)}
                >
                  <i style={{ background: l.colour }} />
                  {/* The first word carries it in a row this tight; the
                      full name is the button's accessible name. */}
                  {l.name.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
          <button
            className="anatomy-reassemble"
            onClick={() => {
              if (depth === 0) {
                setDepth(0.72);
                setPeel(0.82);
              } else {
                setDepth(0);
                setPeel(0);
                setHidden(new Set());
                setIsolate(false);
                // At country scale there is no province to step back to; the
                // old non-null assertion wrote a province selection holding
                // null, which the URL then carried as "province:null".
                if (selected) selectDistrict(selected, null);
              }
            }}
          >
            {depth === 0 ? "Separate regions" : "Reassemble"}
          </button>
          {canRecordClips() && (
            <button
              className="anatomy-save-clip"
              onClick={saveClip}
              disabled={recording || !ready}
              aria-describedby="anatomy-clip-status"
            >
              {recording ? "Recording…" : "Save a 6-second clip"}
            </button>
          )}
          {clip && !recording && (
            <p id="anatomy-clip-status" className="anatomy-clip-status" role="status">
              {"saved" in clip ? `Saved ${clip.saved}.` : `Could not make a clip: ${clip.error}.`}
            </p>
          )}
        </div>
        <p className="anatomy-source" role="status">
          {relief === "ready"
            ? reliefNote
            : relief === "failed"
              ? "Regional relief unavailable · overview still usable"
              : "Adding regional relief…"}
        </p>
        <p className="anatomy-footnote">
          {draped && selected ? slicesNote : `${SHAPES_NOTE} · drag to orbit · pinch to zoom`}
        </p>
      </div>
    </div>
  );
}
