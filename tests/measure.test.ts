import assert from "node:assert/strict";
import { test } from "node:test";
import {
  areaText,
  aroundMetres,
  crosses,
  heightSpacing,
  hectaresInside,
  lengthText,
  lineMetres,
  readProfile,
  samplesAlong,
  type LonLat,
} from "../src/lib/measure";

/** A square with sides of `metres`, near Bloemfontein. */
function square(metres: number): LonLat[] {
  const [lon, lat] = [26.2, -29.1];
  const north = metres / 111_195;
  const east = north / Math.cos((lat * Math.PI) / 180);
  return [[lon, lat], [lon + east, lat], [lon + east, lat + north], [lon, lat + north]];
}

test("a square kilometre is 100 hectares, whichever way round it is drawn", () => {
  const field = square(1000);
  assert.ok(Math.abs(hectaresInside(field)! - 100) < 0.5);
  assert.ok(Math.abs(hectaresInside([...field].reverse())! - 100) < 0.5);
  assert.ok(Math.abs(aroundMetres(field) - 4000) < 10);
});

test("a length is taken over the earth, not off the map", () => {
  // Pretoria to Cape Town is about 1 310 km in a straight line.
  const km = lineMetres([[28.188, -25.746], [18.424, -33.925]]) / 1000;
  assert.ok(Math.abs(km - 1310) < 15, `${km}`);
});

test("a boundary that crosses itself, or is not one yet, has no area", () => {
  const [a, b, c, d] = square(1000);
  assert.equal(crosses([a, b, c, d]), false);
  assert.equal(crosses([a, c, b, d]), true);
  assert.equal(hectaresInside([a, c, b, d]), null);
  assert.equal(hectaresInside([a, b]), null);
});

test("samples run evenly from the first point to the last, round every corner", () => {
  const path = square(3000);
  const samples = samplesAlong(path, 30);
  assert.equal(samples.length, 128);
  assert.deepEqual(samples[0].at.map((n) => n.toFixed(6)), path[0].map((n) => n.toFixed(6)));
  assert.deepEqual(samples.at(-1)!.at.map((n) => n.toFixed(6)), path[3].map((n) => n.toFixed(6)));
  const steps = samples.slice(1).map((s, i) => s.along - samples[i].along);
  assert.ok(Math.max(...steps) - Math.min(...steps) < 0.01);
});

test("samples are never closer than the heights they are read from", () => {
  assert.equal(samplesAlong(square(1000).slice(0, 2), 300).length, 4);
  assert.equal(samplesAlong(square(1000).slice(0, 2), 2300).length, 2);
  assert.deepEqual(samplesAlong([[26, -29]], 30), []);
  assert.deepEqual(samplesAlong([[26, -29], [26, -29]], 30), []);
});

test("heights come no finer than they were flown, and coarser from far out", () => {
  assert.equal(heightSpacing(16, -29), 30);
  assert.ok(Math.abs(heightSpacing(8, -29) - 535) < 5);
});

test("a flat line climbs nothing; one metre in one is a hundred percent", () => {
  const samples = [0, 100, 200, 300].map((along) => ({ at: [26, -29] as LonLat, along }));
  assert.deepEqual(readProfile(samples, [1400, 1400, 1400, 1400]), {
    lowest: 1400, highest: 1400, climb: 0, descent: 0, steepest: 0,
  });
  assert.deepEqual(readProfile(samples, [100, 200, 150, 150]), {
    lowest: 100, highest: 200, climb: 100, descent: 50, steepest: 100,
  });
});

test("one missing height leaves the profile unsaid rather than guessed", () => {
  const samples = [0, 100, 200].map((along) => ({ at: [26, -29] as LonLat, along }));
  assert.equal(readProfile(samples, [100, null, 120]), null);
  assert.equal(readProfile(samples.slice(0, 2), [100, 120]), null);
});

test("an area claims no more figures than a finger can place", () => {
  assert.equal(areaText(21.4506), "21.5 ha");
  assert.equal(areaText(1_893_023), "1\u202f893\u202f000 ha");
});

test("lengths read in metres, then kilometres", () => {
  assert.equal(lengthText(840.4), "840 m");
  assert.equal(lengthText(3421), "3.42 km");
  assert.equal(lengthText(128_440), "128.4 km");
});
