/**
 * How far a spot is from the nearest river, dam or power line on the map.
 * The sources answer for a box, so the search starts with a small one and
 * widens it; an answer counts only when nothing nearer could lie outside the
 * box it came from.
 */
import type { InfrastructureKind } from "./infrastructure";
import { WAYS, type Way } from "./lie";
import type { LonLat } from "./measure";

const METRES_PER_DEGREE = 111_195;
/** Half the width of each box, in metres. The last is as wide as the source allows. */
export const REACHES = [2_500, 9_000, 24_000] as const;
/** Boxes snap outward to this grid, so spots near each other share an answer. */
const SNAP = 0.01;
/** What the source will answer for (parseInfrastructureBounds). */
const LIMITS = [16, -35.5, 33, -22] as const;

export interface Nearest {
  metres: number;
  /** Which way it lies, or null when the spot is on it. */
  way: Way | null;
  name: string;
  classification: string;
}

export type Search =
  /** `sure` is false when the source sent only some of what it holds. */
  | { found: Nearest; sure: boolean }
  /** Nothing is mapped nearer than this many metres. */
  | { found: null; beyond: number };

export interface Answer {
  data: GeoJSON.FeatureCollection;
  limited: boolean;
}

export type Ask = (kind: InfrastructureKind, bounds: LonLat4) => Promise<Answer>;
type LonLat4 = [number, number, number, number];

export function boxRound([lon, lat]: LonLat, metres: number): LonLat4 {
  const up = metres / METRES_PER_DEGREE;
  const along = up / Math.cos((lat * Math.PI) / 180);
  const down = (v: number) => Math.floor(v / SNAP) * SNAP;
  const over = (v: number) => Math.ceil(v / SNAP) * SNAP;
  const box = [
    Math.max(LIMITS[0], down(lon - along)),
    Math.max(LIMITS[1], down(lat - up)),
    Math.min(LIMITS[2], over(lon + along)),
    Math.min(LIMITS[3], over(lat + up)),
  ];
  return box.map((v) => Number(v.toFixed(2))) as LonLat4;
}

type Flat = [number, number];

function inside(ring: Flat[]): boolean {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > 0 !== by > 0 && 0 < ((bx - ax) * -ay) / (by - ay) + ax) within = !within;
  }
  return within;
}

/** The nearest point of a line to the origin. */
function closest(line: Flat[]): Flat {
  let best = line[0];
  let least = Math.hypot(...best);
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [dx, dy] = [line[i][0] - ax, line[i][1] - ay];
    const length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
    const p: Flat = [ax + t * dx, ay + t * dy];
    const d = Math.hypot(...p);
    if (d < least) [best, least] = [p, d];
  }
  return best;
}

/** The nearest of the features, over ground small enough to treat as flat. */
export function nearestOf([lon, lat]: LonLat, features: GeoJSON.Feature[]): Nearest | null {
  const east = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const flat = (line: GeoJSON.Position[]) =>
    line.map(([x, y]): Flat => [(x - lon) * east, (y - lat) * METRES_PER_DEGREE]);
  let best: Nearest | null = null;
  for (const { geometry: g, properties } of features) {
    const areas = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : areas.flat();
    // In the outer ring and in no island of it.
    const onIt = areas.some((rings) => rings.filter((ring) => inside(flat(ring))).length % 2 === 1);
    for (const line of lines) {
      if (!line.length) continue;
      const [x, y] = onIt ? [0, 0] : closest(flat(line));
      const metres = Math.hypot(x, y);
      if (best && metres >= best.metres) continue;
      const bearing = (Math.atan2(x, y) * 180) / Math.PI;
      best = {
        metres,
        way: metres < 1 ? null : WAYS[Math.round(((bearing + 360) % 360) / 45) % 8],
        name: String(properties?.name ?? ""),
        classification: String(properties?.classification ?? ""),
      };
    }
  }
  return best;
}

export async function searchNearest(at: LonLat, kind: InfrastructureKind, ask: Ask): Promise<Search> {
  let clear = 0;
  for (const reach of REACHES) {
    let answer: Answer;
    try {
      answer = await ask(kind, boxRound(at, reach));
    } catch (error) {
      // What a smaller box ruled out still holds when a wider one fails.
      if (clear && (error as Error).name !== "AbortError") break;
      throw error;
    }
    const found = nearestOf(at, answer.data.features);
    if (answer.limited) {
      if (found && found.metres > clear) return { found, sure: false };
      break;
    }
    if (found && found.metres <= reach) return { found, sure: true };
    clear = reach;
  }
  if (!clear) throw new Error("Too much is mapped here to say which is nearest.");
  return { found: null, beyond: clear };
}
