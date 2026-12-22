"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import { AERIAL_CATALOGUE } from "@/lib/aerial";
import { group } from "@/lib/format";
import { INFRASTRUCTURE } from "@/lib/infrastructure";
import { TERRAIN_EXAGGERATION } from "@/lib/terrain";
import { heightAt, type TapMode } from "./useTerrainMap";

const EARTH_METRES = 40_075_016.686;
/** MapLibre's world is 512 px wide at zoom 0. */
const WORLD_PX = 512;
/** The longest the scale bar may grow, and into how many squares it is cut. */
const BAR_PX = 128;
const SQUARES = 4;
/** Rivers, dams and lines are fetched from this zoom on. */
export const LOCAL_ZOOM = 11;

/** The longest round distance that fits the bar: 1, 2 or 5 and noughts. */
export function scaleFor(latitude: number, zoom: number): { metres: number; px: number } {
  const perPx = (EARTH_METRES * Math.cos((latitude * Math.PI) / 180)) / (WORLD_PX * 2 ** zoom);
  const most = perPx * BAR_PX;
  const power = 10 ** Math.floor(Math.log10(most));
  const metres = ([5, 2, 1].find((n) => n * power <= most) ?? 1) * power;
  return { metres, px: metres / perPx };
}

const distance = (metres: number) =>
  metres >= 1000 ? `${group(metres / 1000)} km` : `${group(metres)} m`;

interface Reading {
  metres: number;
  px: number;
  /** Undefined until the heights have first loaded. */
  elevation: number | null | undefined;
  close: boolean;
}

/**
 * The strip along the foot of the map, as in a printed sheet's margin: what
 * a tap does, the scale, the height, what the pins are, and whose
 * measurements all of it is.
 */
export default function MapMargin({
  map,
  loaded,
  flat,
  tap,
  onTap,
  status,
  aerial,
  satellite,
  local,
  painted,
  onSources,
}: {
  map: RefObject<LibreMap | null>;
  loaded: boolean;
  flat: boolean;
  tap: TapMode;
  onTap: (tap: TapMode) => void;
  /** How loading the local detail went. */
  status: string;
  aerial: "off" | "loading" | "ready" | "error";
  satellite: boolean;
  /** Whether rivers, dams or power lines are switched on. */
  local: boolean;
  /** The painted land cover shows where imagery is missing. */
  painted: boolean;
  onSources: () => void;
}) {
  const [now, setNow] = useState<Reading | null>(null);
  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance) return;
    const scale = () => {
      const zoom = instance.getZoom();
      setNow((was) => ({
        ...scaleFor(instance.getCenter().lat, zoom),
        elevation: was?.elevation,
        close: zoom >= LOCAL_ZOOM,
      }));
    };
    const height = () => {
      const seen = heightAt(instance, instance.getCenter());
      setNow((was) => was && { ...was, elevation: seen });
    };
    scale();
    instance.on("zoom", scale);
    instance.on("moveend", scale);
    instance.on("idle", height);
    // The map is not idle while any imagery is still on its way.
    const heights = (event: { sourceId?: string }) => {
      if (event.sourceId === "elevation" && instance.isSourceLoaded("elevation")) height();
    };
    instance.on("sourcedata", heights);
    return () => {
      instance.off("zoom", scale);
      instance.off("moveend", scale);
      instance.off("idle", height);
      instance.off("sourcedata", heights);
    };
  }, [map, loaded, flat]);

  return (
    <div className="map-margin" data-overlay data-chrome data-edge="none bottom">
      <div className="map-margin-row">
        <div className="segmented map-inspection-toggle" role="group" aria-label="What a tap on the land does">
          <button type="button" aria-pressed={tap === "spot"} onClick={() => onTap("spot")}>
            Read a spot
          </button>
          <button type="button" aria-pressed={tap === "district"} onClick={() => onTap("district")}>
            Choose a district
          </button>
        </div>
        {now && (
          <div
            className="map-scale"
            role="img"
            aria-label={`Scale at the middle of the map: the bar is ${distance(now.metres)} long`}
          >
            <span className="map-scale-bar" style={{ width: now.px }}>
              {Array.from({ length: SQUARES }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            <span className="num">{distance(now.metres)}</span>
          </div>
        )}
        <p className="terrain-readout num">
          {flat
            ? "Flat view, heights off"
            : now?.elevation == null
              ? now?.elevation === null
                ? "No height here"
                : "Loading heights…"
              : `Centre ≈ ${group(now.elevation)} m`}
        </p>
      </div>
      <div className="map-says">
        <p className="map-pins">
        <i className="state-pin" aria-hidden="true" /> Pins mark districts, not farms.{" "}
        <span className="map-pins-farm">
          <i className="state-pin is-farm" aria-hidden="true" /> Matched farm boundary.
        </span>
      </p>
      <p className="terrain-detail-status" role="status">
        {aerial !== "off" && `${AERIAL_SAYS[aerial]} `}
        {status}.
      </p>
      </div>
      <p className="map-credits">
        {satellite ? (
          <>
            Satellite{" "}
            <a href="https://maps.eox.at/" target="_blank" rel="noreferrer">
              EOX, Copernicus Sentinel
            </a>{" "}
            2016–17
          </>
        ) : (
          <>
            Relief{" "}
            <a href="https://maps.eox.at/#data" target="_blank" rel="noreferrer">
              EOX
            </a>
            ,{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap
            </a>
          </>
        )}
        {painted && ". Land cover ESA WorldCover 2021"}
        {aerial !== "off" && (
          <>
            . Aerial{" "}
            <a href={AERIAL_CATALOGUE} target="_blank" rel="noreferrer">
              NGI, Esri South Africa
            </a>
          </>
        )}
        . Heights{" "}
        <a
          href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
          target="_blank"
          rel="noreferrer"
        >
          Mapzen, USGS, SRTM
        </a>
        <span className="map-credits-more">
          {!flat && `, drawn ×${TERRAIN_EXAGGERATION}`}. Rivers{" "}
          <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">
            Natural Earth
          </a>
          {local && now?.close && (
            <>
              ; {INFRASTRUCTURE.rivers.credit}. Lines {INFRASTRUCTURE.power.credit}
            </>
          )}
        </span>
        .{" "}
        <button type="button" className="link" onClick={onSources}>
          All sources
        </button>
      </p>
    </div>
  );
}

const AERIAL_SAYS = {
  loading: "Loading the aerial photographs…",
  ready: "Aerial photographs on, dates vary.",
  error: "Some aerial photographs did not load; the satellite picture shows there.",
};
