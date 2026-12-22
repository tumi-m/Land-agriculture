/**
 * The relief model's geometry: a province or district outline becomes a
 * surface fine enough to carry real elevation, the walls that drop from its
 * edge, and the line that runs round it.
 *
 * A slab used to be an extrusion: a few huge triangles with vertices only on
 * the outline, so only the outline could be lifted and the inside stayed a
 * flat sheet. Here the inside is split until no edge is longer than the grid
 * the elevation is worth, and every vertex is raised.
 *
 * Splitting always halves an edge at its midpoint, and an edge is split if
 * and only if it is too long. Two neighbours sharing a border therefore cut
 * it in the same places, and the walls and the outline are read back from
 * the surface's own open edges, so pieces meet without a crack.
 *
 * Nothing here needs a renderer; tests/relief.test.ts runs it in Node.
 */
import * as THREE from "three";
import { projectedRings } from "@/lib/geo";
import { elevationAt, worldToLonLat, type Dem } from "@/lib/dem";
import { sceneBounds, sceneUv } from "./textures";

/** How many times life size heights are drawn, against the horizontal scale. */
export const MODEL_EXAGGERATION = 17;
/** The scene spans ~100 units for ~1600 km. */
export const UNITS_PER_METRE = (100 / 1_600_000) * MODEL_EXAGGERATION;
/** Ground under sea level's own surface, so the coast still has an edge. */
export const BASE_THICKNESS = 0.7;

/**
 * The grid the land is modelled on: each height averaged with its neighbours,
 * nearest counting most. Drawn this much taller than life, a single high cell
 * on an escarpment is a needle; the fine detail is in the skin's shading.
 */
export function softened(dem: Dem): Dem {
  const { width, height, metres } = dem;
  const pass = (from: Float32Array, step: number, along: (i: number) => [number, number]) => {
    const to = new Float32Array(from.length);
    for (let i = 0; i < from.length; i++) {
      const [at, last] = along(i);
      const before = from[at > 0 ? i - step : i];
      const after = from[at < last ? i + step : i];
      to[i] = (before + 2 * from[i] + after) / 4;
    }
    return to;
  };
  const across = pass(metres, 1, (i) => [i % width, width - 1]);
  return { ...dem, metres: pass(across, width, (i) => [Math.floor(i / width), height - 1]) };
}

export interface Surface {
  /** x, z pairs in scene space. */
  points: number[];
  index: number[];
}

/** Splits every edge longer than `max` at its midpoint, sharing the new points. */
export function refine(surface: Surface, max: number): Surface {
  const points = surface.points.slice();
  let index = surface.index;
  const limit = max * max;
  const middles = new Map<number, number>();
  const length = (a: number, b: number) =>
    (points[a * 2] - points[b * 2]) ** 2 +
    (points[a * 2 + 1] - points[b * 2 + 1]) ** 2;
  const middle = (a: number, b: number) => {
    const key = a < b ? a * 0x4000000 + b : b * 0x4000000 + a;
    let m = middles.get(key);
    if (m === undefined) {
      m = points.length / 2;
      points.push(
        (points[a * 2] + points[b * 2]) / 2,
        (points[a * 2 + 1] + points[b * 2 + 1]) / 2,
      );
      middles.set(key, m);
    }
    return m;
  };
  for (let split = true; split; ) {
    split = false;
    const next: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const t = [index[i], index[i + 1], index[i + 2]];
      const l = [length(t[0], t[1]), length(t[1], t[2]), length(t[2], t[0])];
      const e = l[0] >= l[1] && l[0] >= l[2] ? 0 : l[1] >= l[2] ? 1 : 2;
      if (l[e] <= limit) {
        next.push(t[0], t[1], t[2]);
        continue;
      }
      split = true;
      const a = t[e];
      const b = t[(e + 1) % 3];
      const c = t[(e + 2) % 3];
      const m = middle(a, b);
      next.push(a, m, c, m, b, c);
    }
    index = next;
  }
  return { points, index };
}

/** The surface inside an outline, facing up, no edge longer than `edge`. */
export function outlineSurface(
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
  edge: number,
): Surface {
  const points: number[] = [];
  const index: number[] = [];
  for (const { outer, holes } of projectedRings(geometry)) {
    const vectors = (ring: [number, number][]) => {
      const v = ring.map(([x, y]) => new THREE.Vector2(x, y));
      // Rings arrive closed; the triangulator wants the last point left off.
      if (v.length > 1 && v[0].equals(v[v.length - 1])) v.pop();
      return v;
    };
    const contour = vectors(outer);
    if (contour.length < 3) continue;
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    const cuts = holes.map(vectors).filter((h) => h.length > 2);
    for (const cut of cuts) if (!THREE.ShapeUtils.isClockWise(cut)) cut.reverse();
    const start = points.length / 2;
    for (const p of [contour, ...cuts].flat()) points.push(p.x, -p.y);
    for (const face of THREE.ShapeUtils.triangulateShape(contour, cuts))
      index.push(...face.map((i) => i + start));
  }
  return refine({ points, index }, edge);
}

/** The surface's open edges, each in the direction its triangle runs. */
export function openEdges(index: ArrayLike<number>): [number, number][] {
  const seen = new Map<number, [number, number]>();
  for (let i = 0; i < index.length; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = index[i + e];
      const b = index[i + ((e + 1) % 3)];
      const key = a < b ? a * 0x4000000 + b : b * 0x4000000 + a;
      if (seen.has(key)) seen.delete(key);
      else seen.set(key, [a, b]);
    }
  return [...seen.values()];
}

/** Height of the land at a scene point, in scene units above sea level. */
export function landHeight(dem: Dem | null, x: number, z: number): number {
  if (!dem) return 0;
  const lonLat = worldToLonLat(x, z);
  if (!lonLat) return 0;
  return Math.max(0, elevationAt(dem, lonLat[0], lonLat[1])) * UNITS_PER_METRE;
}

export interface SlabOptions {
  /** Where the piece is built around, in scene space. */
  origin: { x: number; z: number };
  /** Height of the surface at sea level, above the piece's own floor. */
  rise: number;
  /** Wall thickness under the surface, or null for a wall to the floor. */
  sheet: number | null;
  /** How much of the land's height the surface follows; all of it by default. */
  relief?: number;
  /** How much of it the underside follows; as much as the surface by default. */
  under?: number;
}

export interface Slab {
  cap: THREE.BufferGeometry;
  wall: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
}

/** Shared vertex buffers for one outline, before it is raised. */
export function makeSlab(surface: Surface, options: SlabOptions): Slab {
  const { origin } = options;
  const count = surface.points.length / 2;
  const cap = new THREE.BufferGeometry();
  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const bounds = sceneBounds();
  for (let i = 0; i < count; i++) {
    const x = surface.points[i * 2];
    const z = surface.points[i * 2 + 1];
    position[i * 3] = x - origin.x;
    position[i * 3 + 2] = z - origin.z;
    const [u, v] = sceneUv(x, z, bounds);
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  cap.setAttribute("position", new THREE.BufferAttribute(position, 3));
  cap.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  cap.setIndex(surface.index);

  const edges = openEdges(surface.index);
  const wall = new THREE.BufferGeometry();
  wall.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(edges.length * 18), 3),
  );
  const shade = new Float32Array(edges.length * 18);
  // Lit at the lip and darker at the foot, so a cut edge reads as depth.
  for (let e = 0; e < edges.length; e++)
    [0.74, 0.74, 1, 0.74, 1, 1].forEach((s, v) => shade.fill(s, (e * 6 + v) * 3, (e * 6 + v) * 3 + 3));
  wall.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const rim = new THREE.BufferGeometry();
  rim.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(edges.length * 6), 3),
  );
  const slab = { cap, wall, rim };
  cap.userData.edges = edges;
  raiseSlab(slab, null, options);
  return slab;
}

/** Puts a slab on the land, or flat at sea level while `dem` is still loading. */
export function raiseSlab(slab: Slab, dem: Dem | null, options: SlabOptions): void {
  const { origin, rise, sheet, relief = 1, under = relief } = options;
  const { cap, wall, rim } = slab;
  const top = cap.getAttribute("position") as THREE.BufferAttribute;
  const land = new Float32Array(top.count);
  for (let i = 0; i < top.count; i++) {
    land[i] = landHeight(dem, top.getX(i) + origin.x, top.getZ(i) + origin.z);
    top.setY(i, rise + relief * land[i]);
  }
  top.needsUpdate = true;
  cap.computeVertexNormals();
  cap.computeBoundingBox();
  cap.computeBoundingSphere();

  const side = wall.getAttribute("position") as THREE.BufferAttribute;
  const line = rim.getAttribute("position") as THREE.BufferAttribute;
  (cap.userData.edges as [number, number][]).forEach(([a, b], e) => {
    const [ax, ay, az] = [top.getX(a), top.getY(a), top.getZ(a)];
    const [bx, by, bz] = [top.getX(b), top.getY(b), top.getZ(b)];
    const af = sheet === null ? 0 : rise + under * land[a] - sheet;
    const bf = sheet === null ? 0 : rise + under * land[b] - sheet;
    const v = e * 6;
    side.setXYZ(v, ax, af, az);
    side.setXYZ(v + 1, bx, bf, bz);
    side.setXYZ(v + 2, bx, by, bz);
    side.setXYZ(v + 3, ax, af, az);
    side.setXYZ(v + 4, bx, by, bz);
    side.setXYZ(v + 5, ax, ay, az);
    line.setXYZ(e * 2, ax, ay + 0.04, az);
    line.setXYZ(e * 2 + 1, bx, by + 0.04, bz);
  });
  side.needsUpdate = true;
  line.needsUpdate = true;
  roundWalls(slab);
  wall.computeBoundingSphere();
  rim.computeBoundingSphere();
}

/**
 * How much of the drawn slope the light sees. Lit at its full exaggerated
 * steepness every hill has a black side; a shaded map keeps its slopes gentle
 * so the colours underneath can still be read.
 */
const SLOPE_SHARE = 0.5;
/**
 * And how much of the wide slope, read over some 40 km: an engraver shades the
 * great steps of a country first and its ridges second, or a whole range
 * turns to crumpled paper and the escarpment is lost in it.
 */
const FORM_SHARE = 1.5;
const FORM_CELLS = 9;

/**
 * Which way is out at each point of the outline, with the small teeth of a
 * traced coast smoothed away: its bays stay, and the hairlines between teeth
 * do not.
 */
function outward(cap: THREE.BufferGeometry): Map<number, THREE.Vector2> {
  const top = cap.getAttribute("position");
  const edges = cap.userData.edges as [number, number][];
  const out = edges.map(([a, b]) => {
    const n = new THREE.Vector2(top.getZ(a) - top.getZ(b), top.getX(b) - top.getX(a));
    return n.normalize();
  });
  const corner = new Map<number, THREE.Vector2>();
  edges.forEach((edge, e) => {
    for (const v of edge) corner.set(v, (corner.get(v) ?? new THREE.Vector2()).add(out[e]));
  });
  for (let pass = 0; pass < 6; pass++) {
    const shared = new Map([...corner].map(([v, n]) => [v, n.clone().normalize()]));
    for (const [a, b] of edges) {
      const [na, nb] = [shared.get(a)!.clone(), shared.get(b)!.clone()];
      corner.get(a)!.normalize().add(nb);
      corner.get(b)!.normalize().add(na);
    }
  }
  for (const n of corner.values()) n.normalize();
  return corner;
}

/**
 * Lights a wall as one winding surface. Lit face by face, a coast of short
 * straight cuts flickers between light and dark like a fan.
 */
function roundWalls({ cap, wall }: Slab): void {
  const edges = cap.userData.edges as [number, number][];
  const corner = outward(cap);
  const normal = new Float32Array(edges.length * 18);
  edges.forEach(([a, b], e) => {
    const [na, nb] = [corner.get(a)!, corner.get(b)!];
    [na, nb, nb, na, nb, na].forEach((n, i) => normal.set([n.x, 0, n.y], (e * 6 + i) * 3));
  });
  wall.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
}

/** How far the shade at a piece's foot reaches over the table, and how it falls off. */
const FOOT_REACH = 1.9;
const FOOT_FALL = [
  [0, 1],
  [0.16, 0.6],
  [0.45, 0.2],
  [1, 0],
] as const;

/**
 * The shade gathered where a piece meets the table: a ribbon round its foot,
 * darkest at the wall. The sun's own shadow only falls to one side, and
 * without this the other side looks cut out and laid on.
 */
export function footShade({ cap }: Slab): THREE.BufferGeometry {
  const top = cap.getAttribute("position");
  const edges = cap.userData.edges as [number, number][];
  const corner = outward(cap);
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const first = new Map<number, number>();
  const ring = (v: number) => {
    const known = first.get(v);
    if (known !== undefined) return known;
    const start = position.length / 3;
    first.set(v, start);
    const n = corner.get(v)!;
    for (const [far, dark] of FOOT_FALL) {
      position.push(top.getX(v) + n.x * far * FOOT_REACH, 0, top.getZ(v) + n.y * far * FOOT_REACH);
      colour.push(1, 1, 1, dark);
    }
    return start;
  };
  for (const [a, b] of edges) {
    const [i, j] = [ring(a), ring(b)];
    for (let k = 0; k < FOOT_FALL.length - 1; k++)
      index.push(i + k, i + k + 1, j + k, j + k, i + k + 1, j + k + 1);
  }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  ribbon.setAttribute("color", new THREE.Float32BufferAttribute(colour, 4));
  ribbon.setIndex(index);
  return ribbon;
}

/** Each cell averaged with those up to `reach` away, along rows and then columns. */
function averaged(from: Float32Array, width: number, height: number, reach: number): Float32Array {
  const along = (source: Float32Array, step: number, length: number, starts: (line: number) => number, lines: number) => {
    const to = new Float32Array(source.length);
    for (let line = 0; line < lines; line++) {
      const start = starts(line);
      const at = (i: number) => source[start + Math.min(length - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        to[start + i * step] = sum / (2 * reach + 1);
        sum += at(i + reach + 1) - at(i - reach);
      }
    }
    return to;
  };
  const rows = along(from, 1, width, (y) => y * width, height);
  return along(rows, width, height, (x) => x, width);
}

/**
 * The land's slope at every point of the elevation grid, as a texture of
 * normals in the scene's own axes (x east, y up, z south). The mesh carries
 * the big shapes; this carries every ridge the elevation grid knows about,
 * at the cost of one texture read.
 */
export function reliefNormals(dem: Dem): { data: Uint8Array<ArrayBuffer>; width: number; height: number } {
  const bounds = sceneBounds(dem);
  const width = dem.width;
  const cell = (bounds.xEast - bounds.xWest) / width;
  const height = Math.round((bounds.zSouth - bounds.zNorth) / cell);
  const metres = new Float32Array(width * height);
  for (let row = 0; row < height; row++) {
    const lat = worldToLonLat(0, bounds.zNorth + (row + 0.5) * cell)?.[1] ?? 0;
    const fy = Math.min(
      dem.height - 1.001,
      Math.max(0, ((dem.north - lat) / (dem.north - dem.south)) * dem.height - 0.5),
    );
    const y = Math.floor(fy);
    const t = fy - y;
    for (let x = 0; x < width; x++)
      metres[row * width + x] =
        dem.metres[y * width + x] * (1 - t) + dem.metres[(y + 1) * width + x] * t;
  }
  const forms = averaged(averaged(metres, width, height, FORM_CELLS), width, height, FORM_CELLS);
  const data = new Uint8Array(width * height * 4);
  const scale = UNITS_PER_METRE / (2 * cell);
  for (let row = 0; row < height; row++)
    for (let x = 0; x < width; x++) {
      const at = (X: number, Y: number) => {
        const i = Math.min(height - 1, Math.max(0, Y)) * width + Math.min(width - 1, Math.max(0, X));
        return metres[i] * SLOPE_SHARE + forms[i] * FORM_SHARE;
      };
      const nx = -(at(x + 1, row) - at(x - 1, row)) * scale;
      const nz = -(at(x, row + 1) - at(x, row - 1)) * scale;
      const l = Math.hypot(nx, 1, nz);
      // Texture rows run south to north, as sceneUv's v does.
      const o = ((height - 1 - row) * width + x) * 4;
      data[o] = Math.round((nx / l / 2 + 0.5) * 255);
      data[o + 1] = Math.round((1 / l / 2 + 0.5) * 255);
      data[o + 2] = Math.round((nz / l / 2 + 0.5) * 255);
      data[o + 3] = 255;
    }
  return { data, width, height };
}
