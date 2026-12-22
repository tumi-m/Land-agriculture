/**
 * The lie of the land at a spot: how steep it is and which way it faces, from
 * nine heights in a square round it (Horn's method, as GIS software does it).
 */
import type { LonLat } from "./measure";

/** Heights further apart than this say how a hill lies, not a field. */
export const CLOSE_ENOUGH = 100;
/** Gentler than this, which way it faces is down to the error in the heights. */
const FLAT = 2;

export const WAYS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
] as const;
export type Way = (typeof WAYS)[number];

export interface Lie {
  /** Metres down for every hundred along. */
  slope: number;
  /** The way the ground falls, or null where it is as good as flat. */
  faces: Way | null;
  /** Metres between the heights it was read from. */
  spacing: number;
}

/** What the map knows of a spot's ground; `lie` is null from too far out. */
export interface GroundReading {
  at: LonLat;
  elevation: number;
  lie: Lie | null;
}

const METRES_PER_DEGREE = 111_195;

/** The nine points to read, north-west first and along each row. */
export function squareRound([lon, lat]: LonLat, spacing: number): LonLat[] {
  const north = spacing / METRES_PER_DEGREE;
  const east = north / Math.cos((lat * Math.PI) / 180);
  return [1, 0, -1].flatMap((up) => [-1, 0, 1].map((right): LonLat => [lon + right * east, lat + up * north]));
}

export function lieOf(heights: (number | null)[], spacing: number): Lie | null {
  if (heights.length !== 9 || heights.some((h) => h === null)) return null;
  const [nw, n, ne, w, , e, sw, s, se] = heights as number[];
  const eastward = (ne + 2 * e + se - (nw + 2 * w + sw)) / (8 * spacing);
  const northward = (nw + 2 * n + ne - (sw + 2 * s + se)) / (8 * spacing);
  const slope = Math.hypot(eastward, northward) * 100;
  if (slope < FLAT) return { slope, faces: null, spacing };
  // It faces the way it falls, which is against the climb.
  const bearing = (Math.atan2(-eastward, -northward) * 180) / Math.PI;
  return { slope, faces: WAYS[Math.round(((bearing + 360) % 360) / 45) % 8], spacing };
}

/** South of the tropic the midday sun stands in the north all year. */
export function sunSays(faces: Way): string | null {
  if (faces.startsWith("north")) return "It faces the midday sun, so it warms and dries out sooner.";
  if (faces.startsWith("south"))
    return "It faces away from the midday sun, so it stays cooler and damper, and frost lies longer.";
  return null;
}
