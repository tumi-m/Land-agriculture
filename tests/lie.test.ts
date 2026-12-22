import assert from "node:assert/strict";
import { test } from "node:test";
import { lieOf, squareRound, sunSays, type Way } from "../src/lib/lie";
import { metresBetween, type LonLat } from "../src/lib/measure";

const HERE: LonLat = [30.2, -23.4];

/** Heights of a plane that climbs `east` and `north` metres per metre. */
const plane = (east: number, north: number, spacing = 30) =>
  [1, 0, -1].flatMap((up) => [-1, 0, 1].map((right) => 1000 + (right * east + up * north) * spacing));

test("the nine points stand a spacing apart, north-west first", () => {
  const square = squareRound(HERE, 30);
  assert.equal(square.length, 9);
  assert.ok(square[0][0] < HERE[0] && square[0][1] > HERE[1]);
  assert.deepEqual(square[4], HERE);
  assert.ok(Math.abs(metresBetween(square[3], square[4]) - 30) < 0.1);
  assert.ok(Math.abs(metresBetween(square[1], square[4]) - 30) < 0.1);
});

test("flat ground faces nowhere", () => {
  assert.deepEqual(lieOf(plane(0, 0), 30), { slope: 0, faces: null, spacing: 30 });
  assert.equal(lieOf(plane(0.01, 0), 30)?.faces, null);
});

test("a 45 degree bank that climbs to the south faces north", () => {
  const lie = lieOf(plane(0, -1), 30)!;
  assert.ok(Math.abs(lie.slope - 100) < 1e-6);
  assert.equal(lie.faces, "north");
});

test("ground faces the way it falls, all round the compass", () => {
  const falls: [number, number, Way][] = [
    [-1, -1, "north-east"],
    [-1, 0, "east"],
    [-1, 1, "south-east"],
    [0, 1, "south"],
    [1, 1, "south-west"],
    [1, 0, "west"],
    [1, -1, "north-west"],
  ];
  for (const [east, north, way] of falls) assert.equal(lieOf(plane(east, north), 30)?.faces, way);
});

test("a missing height leaves the slope unsaid", () => {
  assert.equal(lieOf([...plane(0, 1).slice(0, 8), null], 30), null);
});

test("only ground that leans north or south says anything about the sun", () => {
  assert.match(sunSays("north-west")!, /faces the midday sun/);
  assert.match(sunSays("south")!, /away from the midday sun/);
  assert.equal(sunSays("east"), null);
});
