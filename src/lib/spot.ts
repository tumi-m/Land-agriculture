/**
 * What the country-wide estimates say of the square a spot lies in: its main
 * land cover, and the soil's pH and clay. Read from small tiles cut from the
 * same grids the model is painted with (scripts/data/bake-spots.mjs).
 */
import LANDCOVER from "../../public/data/layers/landcover.json";
import CLAY from "../../public/data/layers/soil-clay.json";
import PH from "../../public/data/layers/soil-ph.json";
import type { LonLat } from "./measure";

const TILE = 64;
const CELLS = TILE * TILE;
const NOTHING = 255;

/** The grid's squares are 1.6 km across and 1.8 km down. */
export const SPOT_SQUARE = "one square of about 1.7 km";

export interface Spot {
  /** Land cover class and its name, or null where none is recorded. */
  cover: { code: string; name: string } | null;
  ph: number | null;
  clayPercent: number | null;
}

/** Which tile a spot is in, and where in it; null off the grid. */
export function spotCell([lon, lat]: LonLat): { tile: string; index: number } | null {
  const { west, east, south, north, width, height } = LANDCOVER;
  if (!(lon >= west && lon < east && lat > south && lat <= north)) return null;
  const x = Math.floor(((lon - west) / (east - west)) * width);
  const y = Math.floor(((north - lat) / (north - south)) * height);
  return {
    tile: `${Math.floor(x / TILE)}-${Math.floor(y / TILE)}`,
    index: (y % TILE) * TILE + (x % TILE),
  };
}

export function readSpot(tile: Uint8Array, index: number): Spot {
  if (tile.length !== CELLS * 3) throw new Error("The soil and land cover file is damaged.");
  const [cover, ph, clay] = [0, 1, 2].map((layer) => tile[layer * CELLS + index]);
  const name = (LANDCOVER.legend as Record<string, string>)[cover];
  return {
    cover: name ? { code: String(cover), name } : null,
    ph: ph === NOTHING ? null : ph * PH.step - PH.offset,
    clayPercent: clay === NOTHING ? null : (clay * CLAY.step - CLAY.offset) / 10,
  };
}

const UNKNOWN: Spot = { cover: null, ph: null, clayPercent: null };

export async function fetchSpot(at: LonLat, signal: AbortSignal): Promise<Spot> {
  const cell = spotCell(at);
  if (!cell) return UNKNOWN;
  const response = await fetch(`/data/spots/${cell.tile}.bin`, { signal });
  // Open sea has no tile.
  if (response.status === 404) return UNKNOWN;
  if (!response.ok) throw new Error("The soil and land cover file did not load.");
  return readSpot(new Uint8Array(await response.arrayBuffer()), cell.index);
}

/** How a soil this clayey behaves; the number, in a farmer's words. */
export function clayBand(percent: number): string {
  if (percent < 10) return "sandy, drains fast and holds little water";
  if (percent < 20) return "light, easy to work";
  if (percent < 35) return "medium, holds water well";
  return "heavy, holds water but is slow to drain";
}
