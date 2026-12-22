"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { DEM_ATTRIBUTION } from "@/lib/dem";
import { DISTRICTS_BY_PROVINCE, PROVINCE_BOXES, PROVINCE_SHAPES, shortDistrict } from "@/lib/geo";
import { PROVINCES, SHORT_NAMES } from "@/content/provinces";
import { LAND_LAYERS, noticeCountLabel, noticesForDistrict, type LandLayer } from "@/lib/exploded-map";
import { NOTICE_CHECKED, type FarmNotice } from "@/content/farm-notices";
import GovernmentNotices from "@/components/GovernmentNotices";
import ProvincePanel from "@/components/ProvincePanel";
import Panel from "@/components/ui/Panel";
import { LAND_KEY, layerFact } from "@/lib/district-data";
import { cx, shortDate } from "@/lib/format";
import type { Listing, ProvinceCode } from "@/lib/types";
import { useExplorer } from "@/state/explorer";
import { MODEL_EXAGGERATION } from "@/scene/relief";
import { SLABS } from "@/design/ramps";
import DistrictLayerCard from "./DistrictLayerCard";
import FilmDialog from "./FilmDialog";
import Locator from "./Locator";
import ModelDock from "./ModelDock";
import StageTitle from "./StageTitle";
import StoryPlayer, { StoryList } from "./StoryPlayer";
import { useStory } from "./useStory";
import { usePlace } from "./usePlace";
import { SEA_NAMES, useModelScene } from "./useModelScene";
import { canRecordClips, recordOrbit } from "@/scene/clip";
import DISTRICT_STATS from "@/data/district-stats.json";
import SKIN from "../../../public/data/layers/skin.json";
import SOIL_PH from "../../../public/data/layers/soil-ph.json";
import RAIN from "../../../public/data/layers/rain.json";

const EXPLORED_KEY = "asbonge-explored";
/** How far a place opens on arrival, so its parts can be seen and chosen. */
const OPEN_DEPTH = 0.4;
const OPEN_PEEL = 0.82;
const BARELY = 0.02;

/** The survey behind the surface; its elevation and rivers are named apart. */
const SKIN_SOURCE = SKIN.source.split(";")[0];
const RELIEF_NOTE = `Heights are drawn ${MODEL_EXAGGERATION} times taller than real, so hills show: ${DEM_ATTRIBUTION}, smoothed on a grid of about 2.3 km. Rivers and borders Natural Earth.`;
const SLICES_NOTE = `Land cover ${SKIN_SOURCE} (${SKIN.date}). Soil pH ${SOIL_PH.source.replace(/ pH.*/, "")} (${SOIL_PH.date}). Rainfall ${RAIN.source} (${RAIN.date}). Each on a grid of about 1.7 km; slab thickness is not soil depth.`;
const COVER_NOTE = `Land cover ${SKIN_SOURCE} (${SKIN.date}), on a grid of about 1.7 km.`;
const PINS_NOTE = `Pins mark districts with state farm adverts, not farms: DLRRD, checked ${shortDate(NOTICE_CHECKED)}.`;

/** Lettered by size of land, as on a printed map: Gauteng small, the Northern Cape large. */
const LARGEST = Math.max(...Object.values(PROVINCE_BOXES).map((b) => b.width * b.height));
const letterSize = (code: ProvinceCode) => {
  const { width, height } = PROVINCE_BOXES[code];
  return 0.94 + 0.96 * Math.sqrt((width * height) / LARGEST);
};

const wideScreen = () => window.matchMedia("(min-width: 901px)").matches;

/**
 * The Model view: the exploded relief of South Africa, the names lettered on
 * it, the title beside it, one dock and one panel. The three.js scene is
 * driven by useModelScene and drawn by src/scene; this component keeps the
 * words around it in step with the explorer store.
 */
export default function ModelView({
  onNotice,
  onTerrain,
  onSearch,
  onSources,
  onOffices,
  adverts,
  hasFeed,
}: {
  onNotice: (n: FarmNotice) => void;
  onTerrain: () => void;
  onSearch: () => void;
  onSources: () => void;
  onOffices: () => void;
  /** The connected feed's own adverts, when there is one. */
  adverts: Listing[];
  hasFeed: boolean;
}) {
  const { province, district, layer, name, notices } = usePlace();
  const districtId = district?.id ?? null;
  const depth = useExplorer((s) => s.depth);
  const peel = useExplorer((s) => s.peel);
  const isolate = useExplorer((s) => s.isolate);
  const cameraPreset = useExplorer((s) => s.cameraPreset);
  const { setHidden, setIsolate, setStory, selectProvince, selectDistrict, selectLayer } =
    useExplorer.getState();

  const [panelOpen, setPanelOpen] = useState(() => !!districtId || (!!province && wideScreen()));
  const told = useStory();
  /** The list of stories is open. */
  const [choosing, setChoosing] = useState(false);
  /** Something is being read beside the land. */
  const reading = panelOpen || choosing || !!told;
  // A first visit: the dock says what the slider does. Once anything has
  // been opened or moved, never again.
  const [film, setFilm] = useState(false);
  const [fresh, setFresh] = useState(false);
  const touched = !!province || depth > BARELY;
  useEffect(() => {
    try {
      if (touched) localStorage.setItem(EXPLORED_KEY, "1");
      setFresh(!touched && localStorage.getItem(EXPLORED_KEY) !== "1");
    } catch {
      setFresh(false);
    }
  }, [touched]);

  // Arriving somewhere opens it: a province parts into its districts, a
  // district lifts into its layers, and stepping back out closes them again.
  // A depth the link asked for, or the reader set, is left as it is.
  const was = useRef<{ province: ProvinceCode | null; district: string | null } | null>(null);
  /** How far apart the country stood before a province was opened from it. */
  const countryDepth = useRef(0);
  useEffect(() => {
    const before = was.current;
    was.current = { province, district: districtId };
    const now = useExplorer.getState();
    if (districtId) {
      if (now.peel < BARELY) now.setPeel(OPEN_PEEL);
    } else if (before?.district) now.setPeel(0);
    if (before?.province === province) return;
    if (province) {
      if (now.depth < BARELY) now.setDepth(OPEN_DEPTH);
    } else if (before) now.setDepth(countryDepth.current);
  }, [province, districtId]);
  useEffect(() => {
    if (!province) countryDepth.current = depth;
  }, [province, depth]);

  // The panel follows the place. A district is there to be read; a province
  // leaves a small screen to the land until its details are asked for.
  const place = `${province}/${districtId}`;
  const placeWas = useRef(place);
  useEffect(() => {
    if (placeWas.current === place) return;
    placeWas.current = place;
    setChoosing(false);
    setPanelOpen(!!districtId || (!!province && wideScreen()));
  }, [place, province, districtId]);

  const scene = useModelScene({ selected: province, district: districtId, depth, peel, layer }, () =>
    setPanelOpen(true),
  );
  const { ready, settled, relief, draped, failed, hover, host: stageHost } = scene;

  /** The live land has its surface and can take over from the photograph. */
  const shown = ready && relief !== "loading";

  const chooseSlice = (slice: LandLayer) => {
    if (!province || !districtId) return;
    if (slice === "opportunity") selectDistrict(province, districtId);
    else selectLayer(province, districtId, slice);
    setPanelOpen(true);
  };
  const chooseDistrict = (id: string | null) => {
    if (!province) return;
    setHidden(new Set());
    if (!id) return selectDistrict(province, null);
    // Moving to a neighbour keeps the slice being read, so the card's
    // numbers can travel from one district to the next.
    if (layer === "opportunity") selectDistrict(province, id);
    else selectLayer(province, id, layer);
    setPanelOpen(true);
  };

  const layerMeta = LAND_LAYERS.find((l) => l.id === layer)!;
  const announcement = district
    ? `${district.name}, ${layerMeta.name} layer.`
    : province
      ? `${name} opened: ${DISTRICTS_BY_PROVINCE[province].length} districts.`
      : "South Africa: nine provinces.";

  const closePanel = () => {
    setPanelOpen(false);
    setChoosing(false);
    setStory(null);
    // The button that opens it again has just appeared; hand focus to it.
    requestAnimationFrame(() =>
      stageHost.current?.parentElement
        ?.querySelector<HTMLButtonElement>(".stage-open")
        ?.focus({ preventScroll: true }),
    );
  };
  useEffect(() => {
    if (!reading) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      closePanel();
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closePanel only reads refs
  }, [reading]);

  // An open panel claims part of the stage: frame the model in what is left.
  const { reframe } = scene;
  const framed = useRef(reframe);
  framed.current = reframe;
  useEffect(() => {
    framed.current();
  }, [reading]);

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

  const [clip, setClip] = useState<
    { progress: number } | { saved: string } | { error: string } | null
  >(null);
  const recording = clip !== null && "progress" in clip;
  const saveClip = async () => {
    const engine = scene.core.current;
    if (!engine || recording) return;
    setClip({ progress: 0 });
    try {
      const { blob, name: file } = await recordOrbit(engine, {
        /** The place the clip is named and captioned after. */
        place: district && province ? `${PROVINCES[province].name} · ${district.name}` : name,
        // What the frame shows, and whose measurements it is drawn from.
        pivot: scene.pivot(),
        sources: [
          `District boundaries: Code for Germany (${DISTRICT_STATS.boundaries.date}), names updated to current official names`,
          draped && province ? SLICES_NOTE : COVER_NOTE,
          ...(relief === "ready" ? [RELIEF_NOTE] : []),
          ...(district ? [] : [PINS_NOTE]),
        ],
        onProgress: (progress) => setClip({ progress }),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setClip({ saved: file });
    } catch (error) {
      setClip({ error: error instanceof Error ? error.message : "the clip could not be made" });
    }
  };

  const names = useMemo(
    () =>
      province
        ? DISTRICTS_BY_PROVINCE[province].map((d) => {
            const here = noticesForDistrict(province, d.id);
            return {
              id: d.id,
              name: shortDistrict(d.name),
              note: here.length ? noticeCountLabel(here) : null,
              size: 1.25,
            };
          })
        : PROVINCE_SHAPES.map((p) => ({
            id: p.code as string,
            name: p.name,
            note: null,
            size: letterSize(p.code),
          })),
    [province],
  );
  const facts = Object.fromEntries(
    LAND_LAYERS.map((l) => [
      l.id,
      district
        ? l.id === "opportunity"
          ? notices.length
            ? noticeCountLabel(notices)
            : "No adverts matched yet"
          : layerFact(district.id, l.id)
        : null,
    ]),
  );

  return (
    <div
      className={cx("anatomy-stage", reading && "has-panel")}
      data-camera={cameraPreset ?? "free"}
      data-shown={shown}
      data-settled={settled}
      data-level={district ? "district" : province ? "province" : "country"}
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
      <div className="sea-names" aria-hidden="true">
        {SEA_NAMES.map((sea) => (
          <span
            key={sea.id}
            ref={(node) => {
              if (node) scene.seas.current.set(sea.id, node);
              else scene.seas.current.delete(sea.id);
            }}
          >
            {sea.name}
          </span>
        ))}
      </div>
      {names.map((p) => (
        <button
          key={p.id}
          type="button"
          ref={(node) => {
            if (node) scene.labels.current.set(p.id, node);
            else scene.labels.current.delete(p.id);
          }}
          className={cx("anatomy-label", hover === p.id && "is-hovered")}
          data-short={province ? undefined : SHORT_NAMES[p.id as ProvinceCode]}
          style={{ opacity: 0, "--size": p.size } as CSSProperties}
          tabIndex={-1}
          aria-pressed={p.id === districtId}
          onClick={() =>
            province ? chooseDistrict(p.id) : selectProvince(p.id as ProvinceCode)
          }
        >
          {p.name}
          {p.note && <small>{p.note}</small>}
        </button>
      ))}
      <svg className="anatomy-leaders" aria-hidden="true">
        <defs>
          <marker id="leader-end" viewBox="0 0 12 12" refX="6" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse">
            <circle cx="6" cy="6" r="4.5" />
          </marker>
        </defs>
        {LAND_LAYERS.map((l) => (
          <line
            key={l.id}
            ref={(n) => {
              if (n) scene.leaders.current.set(l.id, n);
              else scene.leaders.current.delete(l.id);
            }}
            markerEnd="url(#leader-end)"
            style={{ opacity: 0 }}
          />
        ))}
      </svg>
      {LAND_LAYERS.map((l) => (
        <button
          key={l.id}
          type="button"
          ref={(n) => {
            if (n) scene.sliceLabels.current.set(l.id, n);
            else scene.sliceLabels.current.delete(l.id);
          }}
          tabIndex={-1}
          className="anatomy-slice-label"
          aria-pressed={layer === l.id}
          style={{ opacity: 0, "--layer": l.colour } as CSSProperties}
          onClick={() => chooseSlice(l.id)}
        >
          <b>{l.name}</b>
          {facts[l.id] && <small>{facts[l.id]}</small>}
        </button>
      ))}

      <div className="model-poster" aria-hidden="true" />
      {!shown && !failed && (
        <div className="stage-state">
          <p>Assembling the land…</p>
        </div>
      )}
      {failed && (
        <div className="stage-state is-failed">
          <p>3D rendering is unavailable on this device.</p>
          <div className="stage-actions">
            <a className="btn-solid" href="/outline">
              Read it as an outline
            </a>
            <button type="button" className="btn" onClick={onTerrain}>
              Open terrain map
            </button>
          </div>
        </div>
      )}
      {recording && (
        <div className="anatomy-recording plate" role="status">
          <p>Making your clip… {Math.round(clip.progress * 100)}%</p>
          <progress max={1} value={clip.progress} aria-label="Clip progress" />
        </div>
      )}

      <StageTitle
        panelOpen={reading}
        onOpenPanel={() => setPanelOpen(true)}
        onSearch={onSearch}
        onFilm={() => setFilm(true)}
        onStories={() => setChoosing(true)}
      />
      {film && <FilmDialog onClose={() => setFilm(false)} />}

      <div className="stage-key" data-overlay data-chrome>
        {!province && (
          <>
            <p>
              <b>What the colours show</b>
            </p>
            <ul className="land-key">
              {LAND_KEY.map((c) => (
                <li key={c.code}>
                  <i style={{ background: c.colour }} />
                  {c.name}
                </li>
              ))}
            </ul>
          </>
        )}
        {province && <Locator province={province} district={districtId} />}
        {province && !district && draped && (
          <ul className="land-key is-row" aria-label="The four layers, from the top down">
            {LAND_LAYERS.map((l) => (
              <li key={l.id}>
                <i style={{ background: SLABS[l.id] }} />
                {TAB_NAMES[l.id]}
              </li>
            ))}
          </ul>
        )}
        <p className="anatomy-footnote" role="status">
          {relief === "loading"
            ? "Adding the real heights…"
            : province
              ? draped
                ? SLICES_NOTE
                : COVER_NOTE
              : `${COVER_NOTE} ${relief === "failed" ? "Real heights could not be loaded, so the land is drawn flat." : RELIEF_NOTE}`}{" "}
          <button type="button" className="link" onClick={onSources}>
            All sources
          </button>
        </p>
      </div>

      {!failed && (
        <ModelDock
          fresh={fresh}
          zoom={scene.zoom}
          reframe={scene.reframe}
          look={scene.look}
          turning={scene.turning}
          toggleTurning={scene.toggleTurning}
          onDistrict={chooseDistrict}
        >
          {canRecordClips() && (
            <button
              type="button"
              className="btn"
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
        </ModelDock>
      )}

      {told ? (
        <StoryPlayer
          {...told}
          onStep={(step) => setStory({ id: told.story.id, step })}
          onMore={() => {
            setStory(null);
            setChoosing(true);
          }}
          onClose={closePanel}
        />
      ) : choosing ? (
        <StoryList
          onStart={(id) => {
            setChoosing(false);
            setStory({ id, step: 0 });
          }}
          onClose={closePanel}
        />
      ) : (
        panelOpen &&
        (district && province ? (
          <Panel
            key="district"
            id="place-panel"
            title={layerMeta.name}
            kicker={district.name}
            swatch={layerMeta.colour}
            closeLabel="Close the layers"
            onClose={closePanel}
          >
            <div className="layer-tabs">
              <div className="segmented" role="group" aria-label="Layers of this district">
                {LAND_LAYERS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={layer === l.id}
                    aria-label={l.name}
                    onClick={() => chooseSlice(l.id)}
                  >
                    <i style={{ background: l.colour }} />
                    {TAB_NAMES[l.id]}
                  </button>
                ))}
              </div>
            </div>
            {layer === "opportunity" ? (
              <GovernmentNotices key={district.id} notices={notices} onSelect={onNotice} />
            ) : (
              <DistrictLayerCard key={layer} district={district.id} layer={layer} />
            )}
            <div className="panel-actions">
              <button type="button" className="btn-solid" onClick={onTerrain}>
                See it on the land
              </button>
              <button
                type="button"
                className="btn anatomy-isolate"
                aria-pressed={isolate}
                onClick={() => setIsolate(!isolate)}
              >
                {isolate ? "Show surrounding land" : "Isolate this district"}
              </button>
            </div>
          </Panel>
        ) : province ? (
          <Panel
            key={province}
            id="place-panel"
            title={`Farming in ${province === "FS" || province === "EC" || province === "WC" || province === "NC" ? "the " : ""}${name}`}
            closeLabel="Close province"
            onClose={closePanel}
          >
            <ProvincePanel
              code={province}
              district={null}
              onSelectDistrict={chooseDistrict}
              notices={notices}
              adverts={adverts.filter((l) => l.province === province)}
              hasFeed={hasFeed}
              onNotice={onNotice}
              onOpenOffices={onOffices}
            />
          </Panel>
        ) : (
          <Panel
            key="country"
            id="place-panel"
            title="State farm adverts"
            kicker="South Africa"
            closeLabel="Close the adverts"
            onClose={closePanel}
          >
            <GovernmentNotices notices={notices} onSelect={onNotice} />
          </Panel>
        ))
      )}
    </div>
  );
}

/** One word each, for four tabs across a phone; the full name is spoken. */
const TAB_NAMES: Record<LandLayer, string> = {
  land: "Cover",
  soil: "Soil",
  climate: "Water",
  opportunity: "State land",
};
