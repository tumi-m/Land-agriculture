/**
 * Measuring on the map: how long a line is, how much land a boundary holds,
 * and how the ground rises along the way. Lengths and areas are taken over a
 * round earth, not off the flat picture, which stretches the south of the
 * country by a fifth against the north.
 */
import { geoArea, geoDistance, geoInterpolate } from "d3-geo";
import { decimal, group, hectares } from "./format";

export type LonLat = [number, number];

const EARTH_METRES = 6_371_008.8;

export const metresBetween = (a: LonLat, b: LonLat) => geoDistance(a, b) * EARTH_METRES;

export function lineMetres(points: LonLat[]): number {
  return points.slice(1).reduce((sum, p, i) => sum + metresBetween(points[i], p), 0);
}

/** The way round a field: the last point joins the first. */
export const aroundMetres = (points: LonLat[]) =>
  points.length < 3 ? lineMetres(points) : lineMetres([...points, points[0]]);

/** Whether two sides of the boundary cross, so it holds no single area. */
export function crosses(points: LonLat[]): boolean {
  const n = points.length;
  const side = (a: LonLat, b: LonLat, c: LonLat) =>
    Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [points[i], points[i + 1], points[j], points[(j + 1) % n]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  return false;
}

/** Hectares inside the points, taken in order; null until they hold an area. */
export function hectaresInside(points: LonLat[]): number | null {
  if (points.length < 3 || crosses(points)) return null;
  const steradians = geoArea({ type: "Polygon", coordinates: [[...points, points[0]]] });
  // Drawn the other way round, a ring holds the rest of the world.
  const inside = Math.min(steradians, 4 * Math.PI - steradians);
  return (inside * EARTH_METRES ** 2) / 10_000;
}

export interface Sample {
  at: LonLat;
  /** Metres from the start of the line. */
  along: number;
}

const MOST_SAMPLES = 128;

/** SRTM read the ground about every 30 m; the tiles add nothing finer. */
const FINEST_HEIGHTS = 30;

/** Metres between the heights the map holds at a zoom: a pixel of its tile. */
export function heightSpacing(zoom: number, latitude: number): number {
  const pixel = (156_543 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
  return Math.max(FINEST_HEIGHTS, pixel);
}

/**
 * Evenly spaced points along a line, no closer together than the heights
 * they will be read from: finer than that would draw detail nobody measured.
 */
export function samplesAlong(points: LonLat[], spacing: number): Sample[] {
  const total = lineMetres(points);
  if (points.length < 2 || total === 0) return [];
  const count = Math.max(2, Math.min(MOST_SAMPLES, Math.floor(total / spacing) + 1));
  const samples: Sample[] = [];
  let leg = 0;
  let before = 0;
  let length = metresBetween(points[0], points[1]);
  for (let i = 0; i < count; i++) {
    const along = (total * i) / (count - 1);
    while (leg < points.length - 2 && along > before + length) {
      before += length;
      leg++;
      length = metresBetween(points[leg], points[leg + 1]);
    }
    const t = length === 0 ? 0 : Math.min(1, (along - before) / length);
    samples.push({ at: geoInterpolate(points[leg], points[leg + 1])(t) as LonLat, along });
  }
  return samples;
}

export interface Profile {
  lowest: number;
  highest: number;
  /** All the uphill on the way, first point to last. */
  climb: number;
  descent: number;
  /** The steepest stretch between two readings, as a percentage. */
  steepest: number;
}

/** What the heights say, or null when any of them is missing. */
export function readProfile(samples: Sample[], heights: (number | null)[]): Profile | null {
  if (samples.length < 3 || heights.length !== samples.length) return null;
  if (heights.some((h) => h === null)) return null;
  const metres = heights as number[];
  let [climb, descent, steepest] = [0, 0, 0];
  for (let i = 1; i < metres.length; i++) {
    const rise = metres[i] - metres[i - 1];
    if (rise > 0) climb += rise;
    else descent -= rise;
    steepest = Math.max(steepest, (Math.abs(rise) / (samples[i].along - samples[i - 1].along)) * 100);
  }
  return { lowest: Math.min(...metres), highest: Math.max(...metres), climb, descent, steepest };
}

/** Hectares to four figures: a finger on a map is no more exact than that. */
export const areaText = (ha: number) => `${hectares(Number(ha.toPrecision(4)))} ha`;

/** "840 m", "3.42 km", "128.4 km". */
export function lengthText(metres: number): string {
  if (metres < 1000) return `${group(Math.round(metres))} m`;
  const km = metres / 1000;
  return `${decimal(km, km < 10 ? 2 : 1)} km`;
}
