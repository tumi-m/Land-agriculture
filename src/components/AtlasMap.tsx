"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GroundReading } from "@/lib/lie";
import type { MapInspection } from "@/lib/map-selection";
import type { CameraPose } from "@/state/explorer";
import type { TerrainQuality } from "@/lib/terrain-quality";
import { setLayerVisibility } from "@/map/layers";
import InfrastructureOverlay, { type InfrastructureFeature } from "./InfrastructureOverlay";
import LayersPanel from "./land/LayersPanel";
import MapMargin, { LOCAL_ZOOM } from "./land/MapMargin";
import MapTools from "./land/MapTools";
import MeasurePanel from "./land/MeasurePanel";
import type { MarkActions, MarkPlace } from "./land/mapMarks";
import { startingQuality, stillness, useTerrainMap, type TapMode } from "./land/useTerrainMap";
import { IconClose } from "./ui/icons";

const CLOSE_UP_ZOOM = 16;

/**
 * The real land: imagery draped over its heights, the country cut out of the
 * sea, names and advert pins on it. This component holds what is switched on;
 * useTerrainMap keeps the map itself, and the plates round it are in
 * src/components/land.
 */
export default function AtlasMap({
  layersOpen,
  onLayers,
  measuring,
  onMeasure,
  onInfrastructure,
  onSources,
  onFallback,
  covering,
  ...input
}: MarkPlace &
  MarkActions & {
    inspection: MapInspection | null;
    onInspect: (point: MapInspection) => void;
    /** The height and slope of the inspected spot, once the map has them. */
    onGround: (ground: GroundReading) => void;
    /** Reports the pose after every move, so a link can carry it. */
    onCamera: (pose: CameraPose) => void;
    /** The pose a shared link arrived with. */
    initialCamera: CameraPose | null;
    layersOpen: boolean;
    onLayers: (open: boolean) => void;
    measuring: boolean;
    onMeasure: (on: boolean) => void;
    /** A river, dam or line was tapped, or its layer was switched off. */
    onInfrastructure: (feature: InfrastructureFeature | null) => void;
    onSources: () => void;
    onFallback: () => void;
    /** Names what covers the land, so a change of it can fit the place again. */
    covering: string;
  }) {
  const host = useRef<HTMLDivElement>(null);
  const [quality, setQuality] = useState<TerrainQuality>(startingQuality);
  const [level, setLevel] = useState(false);
  const flat = level || quality === "economy";
  const [choice, setTap] = useState<TapMode>("spot");
  const tap = measuring ? "measure" : choice;
  const [satellite, setSatellite] = useState(true);
  const [aerialAsked, setAerialAsked] = useState(false);
  const aerial = aerialAsked && satellite && quality !== "economy";
  const [water, setWater] = useState(true);
  const [power, setPower] = useState(true);
  const [status, setStatus] = useState("Zoom in to see water and power lines");
  const [retry, setRetry] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);

  const {
    map,
    loaded,
    painted,
    slow,
    failed,
    tileError,
    demError,
    aerialState,
    setAerialState,
    frame,
    refit,
    release,
  } = useTerrainMap(host, quality, { ...input, flat, tap });

  const covered = useRef(covering);
  useEffect(() => {
    if (covered.current === covering) return;
    covered.current = covering;
    if (loaded) refit();
  }, [covering, loaded, refit]);

  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance) return;
    const show = (id: string, on: boolean) =>
      instance.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("satellite", satellite);
    show("relief", !satellite);
    show("aerial", aerial);
    if (aerial) instance.setSourceTileLodParams(4, 1.5, "aerial");
    setLayerVisibility(instance, "rivers", water);
  }, [map, loaded, satellite, aerial, water]);

  const goClose = (zoom: number, pitch: number) => {
    if (quality === "economy") setQuality("balanced");
    setLevel(false);
    release();
    onLayers(false);
    map.current?.easeTo({
      zoom: Math.max(zoom, map.current.getZoom()),
      pitch,
      duration: stillness() ? 0 : 900,
    });
  };
  const toggleAerial = () => {
    if (aerial) return setAerialAsked(false);
    setAerialState("loading");
    setAerialAsked(true);
    setSatellite(true);
    goClose(CLOSE_UP_ZOOM, 45);
  };
  const toggleFlat = () => {
    if (flat && quality === "economy") setQuality("balanced");
    setLevel(!flat);
    map.current?.easeTo({
      pitch: flat ? 45 : 0,
      bearing: flat ? map.current.getBearing() : 0,
      duration: stillness() ? 0 : 700,
    });
  };
  // Measured from straight above, as a surveyor draws it: on a slant a straight
  // side climbs every ridge it crosses and is lost behind the next one.
  const leaning = useRef<number | null>(null);
  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance) return;
    const lean = (pitch: number) => instance.easeTo({ pitch, duration: stillness() ? 0 : 700 });
    if (measuring) {
      leaning.current = instance.getPitch();
      lean(0);
    } else if (leaning.current !== null) {
      if (instance.getPitch() < 1) lean(leaning.current);
      leaning.current = null;
    }
  }, [map, loaded, measuring]);
  const moveBy = (zoom: number, degrees: number) => {
    const instance = map.current;
    if (!instance) return;
    release();
    instance.easeTo({
      zoom: instance.getZoom() + zoom,
      bearing: instance.getBearing() + degrees,
      duration: stillness() ? 0 : 400,
    });
  };

  const measures = useRef(measuring);
  measures.current = measuring;
  const onSelect = useCallback(
    (feature: InfrastructureFeature) => {
      if (!measures.current) onInfrastructure(feature);
    },
    [onInfrastructure],
  );

  const notice = demError
    ? "Some elevation tiles could not load; relief may be incomplete."
    : tileError
      ? "Some map imagery could not load. You see land cover from 2021 there instead."
      : slow
        ? "Imagery is loading slowly on this connection. Boundaries, adverts and the land information are ready."
        : null;

  return (
    <div className="terrain-map" data-tap={tap} data-painted={painted}>
      <div
        ref={host}
        className="terrain-canvas"
        role="group"
        aria-label="Interactive 3D terrain map of South Africa"
      />
      {!painted && !failed && (
        <div className="stage-state terrain-loading" role="status">
          <p>Bringing the land into view…</p>
        </div>
      )}
      {failed && (
        <div className="stage-state is-failed" role="alert">
          <p>The terrain map could not start on this device.</p>
          <button type="button" className="btn-solid" onClick={onFallback}>
            Compare the provinces instead
          </button>
          <a className="btn" href="/outline">
            Read it as an outline
          </a>
        </div>
      )}
      {loaded && notice && notice !== dismissed && (
        <div className="terrain-notice" role="status">
          <p>{notice}</p>
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss this message"
            onClick={() => setDismissed(notice)}
          >
            <IconClose />
          </button>
        </div>
      )}
      {!failed && (
        <>
          <MapTools
            disabled={!loaded}
            flat={flat}
            layersOpen={layersOpen}
            onZoom={(by) => moveBy(by, 0)}
            onRotate={(degrees) => moveBy(0, degrees)}
            onFlat={toggleFlat}
            onReframe={() => frame()}
            onLayers={() => onLayers(!layersOpen)}
            measuring={measuring}
            onMeasure={() => onMeasure(!measuring)}
          />
          <MapMargin
            map={map}
            loaded={loaded}
            flat={flat}
            tap={tap}
            onTap={(next) => {
              setTap(next);
              onMeasure(false);
            }}
            status={status}
            aerial={aerial ? aerialState : "off"}
            satellite={satellite}
            local={water || power}
            painted={tileError || slow}
            onSources={onSources}
          />
        </>
      )}
      {layersOpen && (
        <LayersPanel
          disabled={!loaded}
          satellite={satellite}
          onSatellite={setSatellite}
          aerial={aerial}
          onAerial={toggleAerial}
          water={water}
          onWater={(on) => {
            setWater(on);
            if (!on) onInfrastructure(null);
          }}
          power={power}
          onPower={(on) => {
            setPower(on);
            if (!on) onInfrastructure(null);
          }}
          onNear={() => goClose(LOCAL_ZOOM + 1, 50)}
          onRetry={() => setRetry((n) => n + 1)}
          quality={quality}
          onQuality={setQuality}
          onClose={() => onLayers(false)}
        />
      )}
      {measuring && loaded && map.current && (
        <>
          <i className="measure-centre" aria-hidden="true" />
          <MeasurePanel map={map.current} onClose={() => onMeasure(false)} />
        </>
      )}
      {loaded && map.current && (
        <InfrastructureOverlay
          map={map.current}
          water={water}
          power={power}
          paused={quality === "economy"}
          retry={retry}
          onSelect={onSelect}
          onStatus={setStatus}
        />
      )}
    </div>
  );
}
