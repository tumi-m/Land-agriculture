/**
 * The shot: where the camera stands and how far the land is open, as plain
 * functions of the film's frame. Nothing here draws. The 3D stage, the names
 * laid over it and the leader lines all read this, so they cannot disagree
 * about where a thing is.
 */
import * as THREE from "three";
import { MOVES, PIN_FALL, SCENES, HEIGHT, WIDTH, pinLands, type Beat } from "./timeline";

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
    { x: 0, y: 0, z: 2, turn: -13, tilt: 47, distance: 314, right: -0.034, down: 0.03 },
    { x: 0, y: 0, z: 2, turn: -7, tilt: 49, distance: 306, right: -0.034, down: 0.03 },
  ],
  layers: [
    { x: -30, y: 5.5, z: 32, turn: -30, tilt: 31, distance: 51, right: 0.115, down: 0.02 },
    { x: -30, y: 5.5, z: 32, turn: -14, tilt: 28, distance: 47.5, right: 0.115, down: 0.02 },
  ],
  notices: [
    { x: 0, y: 0, z: 0, turn: -9, tilt: 52, distance: 268, right: 0.01, down: 0.06 },
    { x: 0, y: 0, z: 0, turn: -2, tilt: 48, distance: 258, right: 0.01, down: 0.06 },
  ],
  route: [
    { x: 1, y: 0, z: 1, turn: 0, tilt: 44, distance: 208, right: 0.19, down: 0.02 },
    { x: 1, y: 0, z: 1, turn: 4, tilt: 42, distance: 198, right: 0.19, down: 0.02 },
  ],
  process: [
    { x: 1, y: 0, z: 1, turn: 6, tilt: 38, distance: 318, right: 0, down: -0.325 },
    { x: 1, y: 0, z: 1, turn: 10, tilt: 37, distance: 308, right: 0, down: -0.325 },
  ],
  end: [
    { x: 2, y: 0, z: 2, turn: 8, tilt: 45, distance: 212, right: 0.2, down: 0.02 },
    { x: 2, y: 0, z: 2, turn: 12, tilt: 43, distance: 203, right: 0.2, down: 0.02 },
  ],
};
/** How long the camera takes to reach each beat. */
const MOVE: Record<Beat, number> = { title: 1, country: 62, layers: 84, notices: 78, route: 58, process: 54, end: 50 };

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
  const shut = MOVES.country;
  const open = (from: number, over: number, closing: number, closed: number) =>
    ease(frame, from, from + over) * (1 - ease(frame, closing, closed));
  return {
    lines: Math.max(
      ease(frame, country.from + 66, country.from + 92) * (1 - ease(frame, layers.from + 60, layers.from + 100)),
      0.6 * ease(frame, notices.from + 10, notices.from + 60),
    ),
    // The finger's own pull, on the slider that does this in the app.
    provinces: open(MOVES.pull, MOVES.apart - MOVES.pull, layers.from + 6, layers.from + 62),
    quiet: open(MOVES.province, 60, shut + 14, shut + 62),
    districts: open(MOVES.province + 14, 52, shut + 8, shut + 54),
    lift: open(MOVES.district, 44, shut, shut + 48),
    gaps: [0, 1, 2].map((i) => open(MOVES.district + 14 + i * 8, 46, shut - 4 + (2 - i) * 4, shut + 34)),
  };
}

/** How the phone is held: where its middle is in the frame, and how large. */
export interface Hold {
  x: number;
  y: number;
  scale: number;
  /** Turned away from us, to the left, in degrees. */
  turn: number;
}
/** Beside the land, close up for the questions, and out of the frame. */
const BESIDE: Hold = { x: 1608, y: 540, scale: 1.1, turn: -11 };
const BELOW: Hold = { x: 1640, y: 1720, scale: 1.1, turn: -24 };
const CLOSE: Hold = { x: 1352, y: 706, scale: 1.55, turn: 0 };
const CLOSE_LOW: Hold = { ...CLOSE, y: 372 };

export function holdAt(frame: number): Hold {
  const { title, country, route, process, end } = SCENES;
  const moves: [Hold, number, number][] = [
    [BESIDE, title.duration - 34, country.from + 32],
    [CLOSE, route.from - 6, route.from + 44],
    [CLOSE_LOW, route.from + 96, route.from + 134],
    [BELOW, process.from + 4, process.from + 44],
    [BESIDE, end.from - 8, end.from + 40],
  ];
  let hold = BELOW;
  for (const [to, from, until] of moves) {
    if (frame < from) break;
    const t = ease(frame, from, until);
    const was = hold;
    hold = Object.fromEntries((Object.keys(to) as (keyof Hold)[]).map((k) => [k, was[k] + (to[k] - was[k]) * t])) as unknown as Hold;
  }
  // A hand is never quite still.
  return { ...hold, turn: hold.turn + 1.4 * Math.sin(frame / 52), y: hold.y + 3 * Math.sin(frame / 41) };
}

/** How far the eye has left the land for the phone: while there are questions to read. */
export const onPhone = (frame: number) =>
  ease(frame, SCENES.route.from, SCENES.route.from + 44) * (1 - ease(frame, SCENES.process.from, SCENES.process.from + 40));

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
