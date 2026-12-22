import type { ExpressionSpecification, Map as LibreMap, StyleSpecification } from "maplibre-gl";
import { merge } from "topojson-client";
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from "topojson-specification";
import topo from "@/data/sa-districts.topo.json";
import { ATLAS_ATTRIBUTION, TILE_BASE } from "@/lib/atlas";
import { LESOTHO, PROVINCE_SHAPES } from "@/lib/geo";
import { STAGE } from "@/design/ramps";
import { ELEVATION_ATTRIBUTION, ELEVATION_TILES } from "@/lib/terrain";
import { readToken } from "@/lib/tokens";
import type { ProvinceCode } from "@/lib/types";
import SKIN from "../../../public/data/layers/skin.json";

const districts = (topo as unknown as Topology<{ districts: GeometryCollection }>).objects.districts;
const country = merge(
  topo as unknown as Topology,
  districts.geometries as (Polygon | MultiPolygon)[],
);

/** The coast and borders of the country, one ring for each piece of it. */
export const COUNTRY_RINGS = country.coordinates.map((polygon) => polygon[0]);

/** All the water round the country: one sheet with South Africa cut out. */
const SEA: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [-10, -55],
      [60, -55],
      [60, 0],
      [-10, 0],
      [-10, -55],
    ],
    ...COUNTRY_RINGS,
  ],
};

/** How much of the land outside the chosen province shows through. */
const VEIL = 0.62;
const LESOTHO_ID = "lesotho";

const isLesotho: ExpressionSpecification = ["==", ["get", "code"], LESOTHO_ID];
/** Lesotho is a neighbour's land, in the chart's own colour for one; the
 *  other provinces only go quiet under a wash of the sea. */
const quietColour = (sea: string): ExpressionSpecification => {
  const dark = document.documentElement.classList.contains("dark");
  return ["case", isLesotho, STAGE[dark ? "dark" : "light"].veil, sea];
};

/**
 * What lies under the registry's layers: the painted land cover the model
 * wears, which ships with the site and so is there before any tile is; the
 * imagery over it; and the sea, which hides everything that is not the
 * country. The registry (src/map/layers.ts) draws on top of these.
 */
export function landStyle(): StyleSpecification {
  const sea = readToken("--sea");
  return {
    version: 8,
    sources: {
      elevation: {
        type: "raster-dem",
        encoding: "terrarium",
        tiles: [ELEVATION_TILES],
        tileSize: 256,
        maxzoom: 13,
        attribution: ELEVATION_ATTRIBUTION,
      },
      skin: {
        type: "image",
        url: "/data/layers/skin.webp",
        coordinates: [
          [SKIN.west, SKIN.north],
          [SKIN.east, SKIN.north],
          [SKIN.east, SKIN.south],
          [SKIN.west, SKIN.south],
        ],
      },
      satellite: {
        type: "raster",
        tiles: [`${TILE_BASE}s2cloudless_3857/default/g/{z}/{y}/{x}.jpg`],
        tileSize: 256,
        maxzoom: 14,
        // Nothing past the coast or the border is ever seen.
        bounds: [SKIN.west, SKIN.south, SKIN.east, SKIN.north],
        attribution: ATLAS_ATTRIBUTION,
      },
      relief: {
        type: "raster",
        tiles: [`${TILE_BASE}terrain_3857/default/g/{z}/{y}/{x}.jpg`],
        tileSize: 256,
        maxzoom: 13,
        bounds: [SKIN.west, SKIN.south, SKIN.east, SKIN.north],
      },
      sea: { type: "geojson", data: SEA },
      quiet: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            ...PROVINCE_SHAPES.map((shape) => ({
              type: "Feature" as const,
              properties: { code: shape.code as string },
              geometry: shape.geometry,
            })),
            { type: "Feature", properties: { code: LESOTHO_ID }, geometry: LESOTHO },
          ],
        },
      },
    },
    layers: [
      { id: "base", type: "background", paint: { "background-color": sea } },
      { id: "skin", type: "raster", source: "skin", paint: { "raster-fade-duration": 0 } },
      { id: "relief", type: "raster", source: "relief", layout: { visibility: "none" } },
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: { "raster-saturation": 0.08, "raster-contrast": 0.12 },
      },
      {
        id: "quiet",
        type: "fill",
        source: "quiet",
        filter: ["==", ["get", "code"], LESOTHO_ID],
        paint: {
          "fill-color": quietColour(sea),
          "fill-opacity": ["case", isLesotho, 0.84, VEIL],
          "fill-antialias": false,
        },
      },
      { id: "sea", type: "fill", source: "sea", paint: { "fill-color": sea } },
    ],
  };
}

/** The water, and the far edge of a tilted view, in the page's own sea. */
export function paintSea(map: LibreMap): void {
  const sea = readToken("--sea");
  map.setPaintProperty("base", "background-color", sea);
  map.setPaintProperty("sea", "fill-color", sea);
  map.setPaintProperty("quiet", "fill-color", quietColour(sea));
  map.setSky({
    "sky-color": sea,
    "horizon-color": sea,
    "fog-color": sea,
    "fog-ground-blend": 1,
  });
}

/**
 * Lifts the sea and the quiet over what the registry drew, so rivers and
 * borders stop at the coast, and keeps the chosen place's outline on top.
 */
export function floodCoast(map: LibreMap): void {
  for (const id of ["quiet", "sea", "province-focus", "district-focus"])
    map.moveLayer(id, "notice-parcel-fill");
}

/** Everything but the chosen province goes quiet, as neighbours do. */
export function quietAround(map: LibreMap, province: ProvinceCode | null): void {
  map.setFilter(
    "quiet",
    province ? ["!=", ["get", "code"], province] : ["==", ["get", "code"], LESOTHO_ID],
  );
}
