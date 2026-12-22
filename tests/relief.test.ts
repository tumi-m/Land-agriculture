import assert from "node:assert/strict";
import { test } from "node:test";
import { DISTRICTS_BY_PROVINCE, ESWATINI, LESOTHO, PROVINCE_SHAPES } from "../src/lib/geo";
import { worldToLonLat, type Dem } from "../src/lib/dem";
import { stackLevel, sliceHeight, LAND_LAYERS } from "../src/lib/exploded-map";
import { makePiece, PLATE_RISE, raisePiece } from "../src/scene/pieces";
import {
  BASE_THICKNESS,
  openEdges,
  outlineSurface,
  refine,
  reliefNormals,
  softened,
  UNITS_PER_METRE,
} from "../src/scene/relief";

/** A slope that climbs 100 m per degree east, so every height is known. */
const SLOPE: Dem = (() => {
  const [width, height] = [167, 130];
  const metres = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) metres[y * width + x] = ((x + 0.5) / width) * 1670;
  return { west: 16.35, south: -35, east: 33.05, north: -22, width, height, offset: 0, step: 1, metres };
})();

const limpopo = PROVINCE_SHAPES.find((p) => p.code === "LP")!;

test("a surface is split until every edge can follow the land, and keeps its area", () => {
  const area = (s: { points: number[]; index: number[] }) => {
    let sum = 0;
    for (let i = 0; i < s.index.length; i += 3) {
      const [a, b, c] = [s.index[i] * 2, s.index[i + 1] * 2, s.index[i + 2] * 2];
      const p = s.points;
      // Facing up: x to the right and z toward the reader turns this negative.
      const t = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1]);
      assert.ok(t < 0, "a triangle faces down");
      sum -= t / 2;
    }
    return sum;
  };
  const coarse = outlineSurface(limpopo.geometry, 1e6);
  const fine = refine(coarse, 0.8);
  assert.ok(Math.abs(area(coarse) - area(fine)) < 1e-6);
  for (let i = 0; i < fine.index.length; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = fine.index[i + e] * 2;
      const b = fine.index[i + ((e + 1) % 3)] * 2;
      assert.ok(
        Math.hypot(fine.points[a] - fine.points[b], fine.points[a + 1] - fine.points[b + 1]) <= 0.8 + 1e-9,
      );
    }
});

test("two pieces that share a border cut it in the same places, so no crack shows", () => {
  // The same crooked border, walked in opposite directions by each side.
  const border: [number, number][] = [
    [25, -26],
    [25.3, -26.35],
    [24.8, -26.9],
    [25.1, -28],
    [25.05, -29.4],
  ];
  const ring = (...points: [number, number][]) => ({
    type: "Polygon" as const,
    coordinates: [[...points, points[0]]],
  });
  const west = outlineSurface(ring(...border, [21, -29], [22, -26.2]), 0.8);
  const east = outlineSurface(ring(...[...border].reverse(), [28, -25.5], [29, -30]), 0.8);
  const rim = ({ points, index }: typeof west) =>
    openEdges(index).map((edge) =>
      edge.map((i) => `${points[i * 2].toFixed(9)},${points[i * 2 + 1].toFixed(9)}`),
    );
  const theirs = new Set(rim(east).map(([a, b]) => `${b}|${a}`));
  const shared = rim(west).filter(([a, b]) => theirs.has(`${a}|${b}`));
  const length = shared.reduce((sum, [a, b]) => {
    const [ax, az] = a.split(",").map(Number);
    const [bx, bz] = b.split(",").map(Number);
    return sum + Math.hypot(ax - bx, az - bz);
  }, 0);
  const whole = outlineSurface(ring(...border, [21, -29], [22, -26.2]), 1e6);
  let expected = 0;
  for (const [a, b] of openEdges(whole.index)) {
    const p = whole.points;
    const lon = (i: number) => worldToLonLat(p[i * 2], p[i * 2 + 1])!;
    const on = (i: number) =>
      border.some(([x, y]) => Math.hypot(lon(i)[0] - x, lon(i)[1] - y) < 1e-6);
    if (on(a) && on(b))
      expected += Math.hypot(p[a * 2] - p[b * 2], p[a * 2 + 1] - p[b * 2 + 1]);
  }
  assert.ok(shared.length > border.length * 2, "the border was split");
  assert.ok(Math.abs(length - expected) < 1e-6, `${length} of ${expected} is shared`);
});

test("every vertex of a raised piece stands at the height of the land under it", () => {
  const piece = makePiece("LP", "LP", limpopo.geometry, false);
  raisePiece(piece, SLOPE);
  const top = piece.meshes[0].geometry.getAttribute("position");
  let inside = 0;
  for (let i = 0; i < top.count; i++) {
    const [lon] = worldToLonLat(top.getX(i) + piece.origin.x, top.getZ(i) + piece.origin.z)!;
    const metres = (lon - SLOPE.west) * 100;
    assert.ok(Math.abs(top.getY(i) - (PLATE_RISE + metres * UNITS_PER_METRE)) < 0.02);
    inside++;
  }
  assert.ok(inside > 1000, "the inside of the province has its own vertices");
});

test("a closed district is as tall as its province, so opening one does not jump", () => {
  const [district] = DISTRICTS_BY_PROVINCE.LP;
  const piece = makePiece(district.id, "LP", district.geometry, true);
  raisePiece(piece, SLOPE);
  assert.equal(BASE_THICKNESS + sliceHeight(stackLevel(0), 0), PLATE_RISE);
  // The land is the top of the stack and the register is its floor.
  const heights = piece.meshes.map((m) => m.position.y);
  assert.deepEqual([...heights].sort((a, b) => b - a), heights);
  assert.equal(heights[LAND_LAYERS.findIndex((l) => l.id === "opportunity")], 0);
});

test("the slope texture tilts away from rising ground", () => {
  const { data, width, height } = reliefNormals(SLOPE);
  const o = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
  const [x, y, z] = [0, 1, 2].map((i) => (data[o + i] / 255) * 2 - 1);
  assert.ok(x < -0.01, "land climbing east faces west");
  assert.ok(y > 0.9);
  assert.ok(Math.abs(z) < 0.01);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.02);
});

test("Lesotho is the gap in the boundary, not a guess", () => {
  const lons = LESOTHO.coordinates[0].map((p) => p[0]);
  const lats = LESOTHO.coordinates[0].map((p) => p[1]);
  // Published extent: 27.0–29.5° E, 30.7–28.6° S.
  assert.ok(Math.min(...lons) > 26.8 && Math.max(...lons) < 29.7);
  assert.ok(Math.min(...lats) > -30.9 && Math.max(...lats) < -28.4);
});

test("Eswatini fills the bay South Africa's boundary leaves for it, and shares that boundary", () => {
  const ring = ESWATINI.coordinates[0];
  assert.deepEqual(ring[0], ring[ring.length - 1]);
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  // Published extent: 30.8–32.1° E, 27.3–25.7° S.
  assert.ok(Math.min(...lons) > 30.6 && Math.max(...lons) < 32.3);
  assert.ok(Math.min(...lats) > -27.5 && Math.max(...lats) < -25.6);
  // Published area: 17 364 km².
  const twice = ring.slice(1).reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0);
  const km2 = (Math.abs(twice) / 2) * 111.2 * 111.2 * Math.cos((26.5 * Math.PI) / 180);
  assert.ok(Math.abs(km2 - 17364) < 1000, `${Math.round(km2)} km²`);
  const border = new Set(PROVINCE_SHAPES.flatMap((p) => p.geometry.coordinates.flat(2)).map(String));
  const shared = ring.filter((p) => border.has(String(p))).length;
  assert.ok(shared > ring.length * 0.9, `${shared} of ${ring.length}`);
});

test("softening takes the needle off a lone high cell and keeps the plain", () => {
  const metres = new Float32Array(25).fill(100);
  metres[12] = 1700;
  const soft = softened({ ...SLOPE, width: 5, height: 5, metres });
  assert.equal(soft.metres[12], 500);
  assert.equal(soft.metres[0], 100);
  assert.equal(soft.metres.reduce((a, b) => a + b), metres.reduce((a, b) => a + b));
});
