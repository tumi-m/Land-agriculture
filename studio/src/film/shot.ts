/**
 * The shot: where the camera stands and how far the land is open, as plain
 * functions of the film's frame. Nothing here draws. The 3D stage, the names
 * laid over it and the leader lines all read this, so they cannot disagree
 * about where a thing is.
 */
import * as THREE from "three";
import { PIN_FALL, SCENES, HEIGHT, WIDTH, pinLands, type Beat } from "./timeline";

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** 0 before `from`, 1 after `to`, starting and stopping without a jerk. */
export const ease = (frame: number, from: number, to: number) => {
  const t = clamp01((frame - from) / (to - from));
  return t * t * t * (t * (6 * t - 15) + 10);
};
/** Fast away, long to settle: for things that arrive. */
export const arrive = (frame: number, from: number, to: number) =>
  1 - (1 - clamp01((frame - from) / (to - from))) ** 4;

interface Pose {
  /** What the camera looks at, in scene units (1 is about 16 km). */
  x: number;
  y: number;
  z: number;
  /** Round to the east of south, and up from the table, in degrees. */
  turn: number;
  tilt: number;
  distance: number;
  /** Where that lands in the frame, as a share of it from the middle. */
  right: number;
  down: number;
}

/** Each beat's camera, at its start and its end: it never quite stands still. */
const POSES: Record<Beat, [Pose, Pose]> = {
  title: [
    { x: 8, y: 0, z: 6, turn: -30, tilt: 28, distance: 150, right: 0.24, down: 0.03 },
    { x: 6, y: 0, z: 5, turn: -23, tilt: 31, distance: 158, right: 0.24, down: 0.02 },
  ],
  country: [
    { x: 0, y: 0, z: 2, turn: -13, tilt: 47, distance: 246, right: 0.13, down: 0 },
    { x: 0, y: 0, z: 2, turn: -7, tilt: 49, distance: 240, right: 0.13, down: 0 },
  ],
  layers: [
    { x: -30, y: 5.5, z: 32, turn: -30, tilt: 31, distance: 47, right: 0.17, down: 0.02 },
    { x: -30, y: 5.5, z: 32, turn: -14, tilt: 28, distance: 43.5, right: 0.17, down: 0.02 },
  ],
  notices: [
    { x: 0, y: 0, z: 0, turn: -9, tilt: 52, distance: 200, right: 0.15, down: 0.03 },
    { x: 0, y: 0, z: 0, turn: -2, tilt: 48, distance: 192, right: 0.14, down: 0.02 },
  ],
  process: [
    { x: 1, y: 0, z: 1, turn: 3, tilt: 38, distance: 318, right: 0, down: -0.315 },
    { x: 1, y: 0, z: 1, turn: 7, tilt: 37, distance: 308, right: 0, down: -0.315 },
  ],
  end: [
    { x: 2, y: 0, z: 2, turn: 6, tilt: 45, distance: 202, right: 0.18, down: 0.01 },
    { x: 2, y: 0, z: 2, turn: 10, tilt: 43, distance: 192, right: 0.18, down: 0.01 },
  ],
};
/** How long the camera takes to reach each beat. */
const MOVE: Record<Beat, number> = { title: 1, country: 62, layers: 84, notices: 78, process: 54, end: 48 };

const mix = (a: Pose, b: Pose, t: number): Pose => {
  const out = {} as Pose;
  for (const k of Object.keys(a) as (keyof Pose)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  // Distance is felt as a ratio, so it is mixed as one.
  out.distance = a.distance * (b.distance / a.distance) ** t;
  return out;
};

export function poseAt(frame: number): Pose {
  let pose: Pose | null = null;
  for (const [name, scene] of Object.entries(SCENES) as [Beat, (typeof SCENES)[Beat]][]) {
    if (frame < scene.from) break;
    const [a, b] = POSES[name];
    // Not clamped at the end: the drift carries on under the next move, so
    // the camera's speed never steps.
    const here = mix(a, b, (frame - scene.from) / scene.duration);
    pose = pose ? mix(pose, here, ease(frame, scene.from, scene.from + MOVE[name])) : here;
  }
  return pose!;
}

const FOV = 28;

/** Stands a camera where the shot has it at this frame. */
export function aim(camera: THREE.PerspectiveCamera, frame: number): THREE.PerspectiveCamera {
  const p = poseAt(frame);
  const turn = THREE.MathUtils.degToRad(p.turn);
  const tilt = THREE.MathUtils.degToRad(p.tilt);
  camera.fov = FOV;
  camera.aspect = WIDTH / HEIGHT;
  camera.near = 5;
  camera.far = 900;
  camera.position.set(
    p.x + Math.sin(turn) * Math.cos(tilt) * p.distance,
    p.y + Math.sin(tilt) * p.distance,
    p.z + Math.cos(turn) * Math.cos(tilt) * p.distance,
  );
  camera.lookAt(p.x, p.y, p.z);
  camera.setViewOffset(WIDTH, HEIGHT, -p.right * WIDTH, -p.down * HEIGHT, WIDTH, HEIGHT);
  camera.updateMatrixWorld();
  return camera;
}

/** Scene point to frame pixels. */
export function onScreen(camera: THREE.PerspectiveCamera, point: THREE.Vector3): { x: number; y: number } {
  const p = point.clone().project(camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
}

/** How open the land is at a frame, every value 0 to 1. */
export interface Opening {
  /** District borders drawn on the land. */
  lines: number;
  /** Provinces apart from each other. */
  provinces: number;
  /** The rest of the country lying down and pale round the open province. */
  quiet: number;
  /** The open province's districts apart from each other. */
  districts: number;
  /** The featured district clear of the table. */
  lift: number;
  /** Its layers apart, each on its own time, land first. */
  gaps: number[];
}

export function openingAt(frame: number): Opening {
  const { country, layers, notices } = SCENES;
  const shut = notices.from - 12;
  const open = (from: number, over: number, closing: number, closed: number) =>
    ease(frame, from, from + over) * (1 - ease(frame, closing, closed));
  return {
    lines: Math.max(
      ease(frame, country.from + 66, country.from + 92) * (1 - ease(frame, layers.from + 60, layers.from + 100)),
      0.6 * ease(frame, notices.from - 20, notices.from + 40),
    ),
    provinces: open(country.from + 14, 66, layers.from - 4, layers.from + 56),
    quiet: open(layers.from + 10, 60, shut + 14, shut + 66),
    districts: open(layers.from + 34, 60, shut + 8, shut + 56),
    lift: open(layers.from + 56, 56, shut, shut + 50),
    gaps: [0, 1, 2].map((i) => open(layers.from + 84 + i * 9, 50, shut - 8 + (2 - i) * 4, shut + 32)),
  };
}

export interface PinState {
  /** How far above its place, in scene units; 0 once it is in. */
  up: number;
  scale: number;
  /** A lean, in radians, that rings out after it lands. */
  lean: number;
  /** The ripple on the ground: 0 to 1, or null while there is none. */
  ripple: number | null;
}

export function pinAt(frame: number, index: number): PinState | null {
  const since = frame - pinLands(index);
  if (since < -PIN_FALL) return null;
  const falling = clamp01(-since / PIN_FALL);
  const after = Math.max(0, since);
  return {
    up: 8 * falling * falling,
    scale: 1 - ease(-since, PIN_FALL * 0.6, PIN_FALL),
    lean: 0.16 * Math.exp(-after / 7) * Math.sin(after * 0.95),
    ripple: since >= 0 && since < 26 ? since / 26 : null,
  };
}
