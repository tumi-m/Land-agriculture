import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  CAMERA_PRESETS,
  DEFAULT_PRESET,
  cameraAngle,
  presetDirection,
  presetFor,
  sheetInset,
  visibleViewRegion,
  fitView,
  sheetViewOffset,
} from "../src/scene/camera";

test("the three presets are unit directions with a known angle", () => {
  assert.equal(CAMERA_PRESETS.length, 3);
  assert.deepEqual(
    CAMERA_PRESETS.map((p) => p.id),
    ["three-quarter", "top", "side"],
  );
  for (const preset of CAMERA_PRESETS) {
    assert.ok(
      Math.abs(preset.direction.length() - 1) < 1e-6,
      `${preset.id} is not a unit direction`,
    );
  }
  // The top preset looks straight down (0° from vertical); the others are
  // lowered views, so a side-on cross-section reads as flat.
  assert.equal(cameraAngle(presetDirection("top")), 11);
  assert.ok(cameraAngle(presetDirection("three-quarter")) > 30);
  assert.ok(cameraAngle(presetDirection("side")) > 60);
});

test("presetFor finds the matching preset and rejects a free orbit", () => {
  assert.equal(presetFor(presetDirection("top")), "top");
  assert.equal(presetFor(presetDirection("side")), "side");
  assert.equal(presetFor(presetDirection("three-quarter")), "three-quarter");
  assert.equal(
    presetFor(new THREE.Vector3(0.7, 0.2, 0.7).normalize()),
    null,
    "an in-between angle is not claimed as a preset",
  );
  assert.equal(presetFor(presetDirection(DEFAULT_PRESET)), DEFAULT_PRESET);
});

test("a phone's taller three-quarter view is still the three-quarter preset", () => {
  const wide = presetDirection("three-quarter");
  const tall = presetDirection("three-quarter", true);
  assert.ok(Math.abs(tall.length() - 1) < 1e-6, "not a unit direction");
  // Looks further down, so the country fills a stage taller than it is wide.
  assert.ok(cameraAngle(tall) < cameraAngle(wide) - 5);
  assert.ok(cameraAngle(tall) > cameraAngle(presetDirection("top")) + 15);
  assert.equal(presetFor(tall), "three-quarter");
  // Only the resting view has a phone variant.
  for (const id of ["top", "side"] as const)
    assert.deepEqual(presetDirection(id, true), presetDirection(id));
  // The preset's own vector is never handed out to be changed.
  tall.set(0, 0, 0);
  assert.equal(presetFor(presetDirection("three-quarter", true)), "three-quarter");
});

test("the sheet inset leaves the stage beside a wide sheet", () => {
  assert.equal(sheetInset(1440, 400), 1040);
  assert.equal(sheetInset(1440, 1440), 0);
  assert.equal(sheetInset(390, 0), 0, "no sheet means no inset");
});

test("the visible region frames what the sheet leaves", () => {
  assert.deepEqual(
    visibleViewRegion(1440, 900, { right: 400 }),
    { x: 0, y: 0, width: 1040, height: 900 },
  );
  assert.deepEqual(
    visibleViewRegion(390, 844, { bottom: 320 }),
    { x: 0, y: 0, width: 390, height: 524 },
  );
  assert.equal(
    visibleViewRegion(1440, 900, {}),
    null,
    "no inset means no offset",
  );
  assert.equal(
    visibleViewRegion(1440, 900, { left: 0, right: 0, top: 0, bottom: 0 }),
    null,
  );
  assert.equal(
    visibleViewRegion(100, 100, { bottom: 90 }),
    null,
    "a sliver of a viewport is not framed",
  );
});

test("an open sheet shifts the view into the free space instead of zooming it", () => {
  // A 400 px side panel on the right: the frame's centre moves 200 px left,
  // into the middle of the 1040 px that are left, and the camera stands back
  // by the ratio of the widths so the piece still fits.
  const side = sheetViewOffset(1440, 900, { right: 400 })!;
  assert.equal(side.x, 200);
  assert.equal(side.y, 0);
  assert.ok(Math.abs(side.scale - 1440 / 1040) < 1e-9);
  // A bottom sheet on a phone moves the centre up by half its height.
  const bottom = sheetViewOffset(390, 844, { bottom: 320 })!;
  assert.equal(bottom.x, 0);
  assert.equal(bottom.y, 160);
  // A sheet covering almost everything cannot be framed around, and the
  // stand-back is capped so the model never shrinks to a speck.
  assert.equal(sheetViewOffset(100, 100, { bottom: 90 }), null);
  assert.ok(sheetViewOffset(1000, 800, { right: 900 })!.scale <= 1.8);
  assert.equal(sheetViewOffset(1440, 900, {}), null);
});

test("fitView frames every point inside the free part of the stage, and touches it", () => {
  const box = (w: number, h: number, d: number) =>
    [-0.5, 0.5].flatMap((x) =>
      [0, 1].flatMap((y) =>
        [-0.5, 0.5].map((z) => new THREE.Vector3(x * w + 7, y * h, z * d - 4)),
      ),
    );
  for (const points of [box(94, 5, 80), box(10, 28, 9), box(30, 2, 60)])
    for (const preset of CAMERA_PRESETS)
      for (const aspect of [0.46, 1, 1.78]) {
        const free = { width: 0.7, height: 0.6 };
        const fov = 28;
        const { target, distance } = fitView(points, preset.direction, fov, aspect, free);
        const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 5000);
        camera.position.copy(target).addScaledVector(preset.direction, distance);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        let reach = 0;
        for (const p of points) {
          const n = p.clone().project(camera);
          assert.ok(Math.abs(n.x) <= free.width + 1e-6, `${preset.id} x ${n.x}`);
          assert.ok(Math.abs(n.y) <= free.height + 1e-6, `${preset.id} y ${n.y}`);
          reach = Math.max(reach, Math.abs(n.x) / free.width, Math.abs(n.y) / free.height);
        }
        assert.ok(reach > 0.999, `${preset.id} at ${aspect} leaves the stage empty: ${reach}`);
      }
});
