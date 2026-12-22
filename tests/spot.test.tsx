import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PNG } from "pngjs";
import { renderToStaticMarkup } from "react-dom/server";
import { NearestLine, SoilFigures } from "../src/components/land/SpotGround";
import { parseInfrastructureBounds } from "../src/lib/infrastructure";
import { metresBetween, type LonLat } from "../src/lib/measure";
import { boxRound, nearestOf, REACHES, searchNearest, type Answer } from "../src/lib/nearest";
import { sampleRaster, decodeRasterChannel, type RasterMeta } from "../src/lib/raster";
import { readSpot, spotCell } from "../src/lib/spot";

const HERE: LonLat = [30.2, -23.4];
const DEGREE = 111_195;
const EAST = DEGREE * Math.cos((23.4 * Math.PI) / 180);
/** A place so many metres east and north of HERE. */
const off = (east: number, north: number): LonLat => [HERE[0] + east / EAST, HERE[1] + north / DEGREE];

const layer = (name: string) => {
  const meta = JSON.parse(readFileSync(`public/data/layers/${name}.json`, "utf8")) as RasterMeta;
  const png = PNG.sync.read(readFileSync(`public/data/layers/${name}.values.png`));
  return { ...meta, values: decodeRasterChannel(new Uint8ClampedArray(png.data), png.width, png.height, meta) };
};

test("a tile says of a spot what the country-wide grid says", () => {
  const [cover, ph, clay] = ["landcover", "soil-ph", "soil-clay"].map(layer);
  let read = 0;
  for (let lon = 16.6; lon < 33; lon += 0.37)
    for (let lat = -34.9; lat < -22; lat += 0.31) {
      const cell = spotCell([lon, lat])!;
      const file = `public/data/spots/${cell.tile}.bin`;
      const expected = [cover, ph, clay].map((r) => sampleRaster(r, lon, lat));
      if (!existsSync(file)) {
        assert.ok(expected.every(Number.isNaN), `${lon},${lat} has figures but no tile`);
        continue;
      }
      const spot = readSpot(new Uint8Array(readFileSync(file)), cell.index);
      assert.equal(spot.cover?.code ?? "NaN", String(expected[0]));
      assert.ok(Object.is(spot.ph ?? NaN, NaN) ? Number.isNaN(expected[1]) : Math.abs(spot.ph! - expected[1]) < 1e-4);
      assert.ok(spot.clayPercent === null ? Number.isNaN(expected[2]) : Math.abs(spot.clayPercent * 10 - expected[2]) < 1e-3);
      read++;
    }
  assert.ok(read > 1000);
});

test("off the grid there is no tile, and a damaged one is refused", () => {
  assert.equal(spotCell([10, -30]), null);
  assert.equal(spotCell([30, -36]), null);
  assert.throws(() => readSpot(new Uint8Array(5), 0));
});

const line = (points: LonLat[], name = "River"): GeoJSON.Feature => ({
  type: "Feature",
  geometry: { type: "LineString", coordinates: points },
  properties: { name, classification: "" },
});
const square = (east: number, north: number, half: number): LonLat[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => off(east + x * half, north + y * half));
const area = (...rings: LonLat[][]): GeoJSON.Feature => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates: rings },
  properties: { name: "Dam", classification: "" },
});

test("the distance is to the line itself, not to its corners", () => {
  const near = nearestOf(HERE, [line([off(-5000, 800), off(5000, 800)]), line([off(0, -900), off(0, -950)], "Far")])!;
  assert.ok(Math.abs(near.metres - 800) < 1);
  assert.equal(near.way, "north");
  assert.equal(near.name, "River");
  assert.ok(Math.abs(metresBetween(HERE, off(300, 400)) - 500) < 2);
  assert.equal(nearestOf(HERE, [line([off(-700, -700), off(-900, -900)])])!.way, "south-west");
});

test("a spot in a dam is on it, on an island in it is not", () => {
  assert.equal(nearestOf(HERE, [area(square(0, 0, 500))])!.way, null);
  const island = nearestOf(HERE, [area(square(0, 0, 500), square(0, 0, 100))])!;
  assert.ok(Math.abs(island.metres - 100) < 1);
  assert.ok(Math.abs(nearestOf(HERE, [area(square(2000, 0, 500))])!.metres - 1500) < 2);
});

test("every box is one the source will answer for, and holds its whole reach", () => {
  for (const at of [HERE, [18.4, -34.3], [16.5, -28.6], [29.9, -22.2], [20, -34.8]] as LonLat[])
    for (const reach of REACHES) {
      const box = boxRound(at, reach);
      assert.deepEqual(parseInfrastructureBounds(box.join(",")), box);
    }
  const [west, south, east, north] = boxRound(HERE, 2500);
  assert.ok(west <= off(-2500, 0)[0] && east >= off(2500, 0)[0]);
  assert.ok(south <= off(0, -2500)[1] && north >= off(0, 2500)[1]);
});

const answer = (features: GeoJSON.Feature[], limited = false): Answer => ({
  data: { type: "FeatureCollection", features },
  limited,
});
const inTurn = (...answers: (Answer | Error)[]) => {
  let n = 0;
  return async () => {
    const next = answers[n++];
    if (next instanceof Error) throw next;
    return next;
  };
};
const at = (north: number) => line([off(-100, north), off(100, north)]);

test("a find in the corner of a box is not trusted until a wider box agrees", async () => {
  // 3 km off, so something at 2.7 km could lie outside the first box.
  const search = await searchNearest(HERE, "rivers", inTurn(answer([at(3000)]), answer([at(3000), at(-2700)])));
  assert.ok(search.found && search.sure);
  assert.ok(Math.abs(search.found.metres - 2700) < 1);
});

test("nothing found says how far was looked, and no further", async () => {
  const none = answer([]);
  assert.deepEqual(await searchNearest(HERE, "dams", inTurn(none, none, none)), { found: null, beyond: 24_000 });
  assert.deepEqual(await searchNearest(HERE, "dams", inTurn(none, new Error("down"))), { found: null, beyond: 2_500 });
  await assert.rejects(searchNearest(HERE, "dams", inTurn(new Error("down"))));
});

test("part of an answer is said to be part", async () => {
  const search = await searchNearest(HERE, "rivers", inTurn(answer([at(900)], true)));
  assert.ok(search.found && !search.sure);
  assert.match(renderToStaticMarkup(<NearestLine kind="rivers" search={search} />), /About 900 m to the north, or nearer/);
});

test("every figure of the soil carries its source, date and square, and a gap says so", () => {
  const full = renderToStaticMarkup(
    <SoilFigures spot={{ cover: { code: "30", name: "Grassland" }, ph: 5.94, clayPercent: 27.6 }} />,
  );
  for (const words of ["Grassland", "ESA WorldCover 2021", "5.9", "moderately acidic", "28%", "SoilGrids 2.0", "2020 release", "about 1.7 km", "not a soil test"])
    assert.ok(full.includes(words), words);
  const empty = renderToStaticMarkup(<SoilFigures spot={{ cover: null, ph: null, clayPercent: null }} />);
  assert.equal(empty.match(/Not recorded/g)?.length, 3);
});
