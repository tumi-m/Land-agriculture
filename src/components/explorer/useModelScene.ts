"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { loadDem } from "@/lib/dem";
import {
  DISTRICTS,
  DISTRICTS_BY_PROVINCE,
  ESWATINI,
  LESOTHO,
  MAP_HEIGHT,
  MAP_WIDTH,
  PROVINCE_NAMES_AT,
  PROVINCE_SHAPES,
  path,
  project,
} from "@/lib/geo";
import {
  LAND_LAYERS,
  noticesForDistrict,
  sliceHeight,
  spacedLabels,
  stackLevel,
  type LandLayer,
} from "@/lib/exploded-map";
import type { ProvinceCode } from "@/lib/types";
import { isolatedDistrict, useExplorer } from "@/state/explorer";
import {
  DEFAULT_PRESET,
  fitView,
  presetDirection,
  presetFor,
  type CameraPresetId,
} from "@/scene/camera";
import { SHADOW_REACH, createSceneCore, type SceneCore } from "@/scene/core";
import { dress, normalTexture, veilOf } from "@/scene/materials";
import { pieceTransforms, stageDepth } from "@/scene/depth";
import { loadSkin, loadSliceTexture } from "@/scene/textures";
import { SCENE, SLABS } from "@/design/ramps";
import {
  PLATE_RISE,
  buildFootprints,
  edgeAt,
  makePiece,
  raisePiece,
  reachOf,
  seat,
  wallOf,
  type Piece,
} from "@/scene/pieces";
import { makePins } from "@/scene/pins";
import { landHeight, softened } from "@/scene/relief";
import { firstHit, isTap, normalisedPointer, pickableMeshes } from "@/scene/picking";
import {
  clampLabelPoint,
  labelCap,
  labelRank,
  placeLabels,
  projectToScreen,
} from "@/scene/labels";
import { easeOut, prefersReducedMotion } from "@/lib/useTween";

/** How long the camera takes to reach a new selection, and to follow a slider. */
const FLIGHT_MS = 1000;
const FOLLOW_MS = 380;
/** On arrival the provinces part a little and settle back, once. */
const BREATH_MS = 1900;
const BREATH_DEPTH = 0.2;
/** Land outside the choice lies down flat on the table; the choice stands up. */
const RESTING_HEIGHT = 0.1;
const NEIGHBOUR_HEIGHT = 0.1;
/** How far the countries next door fade into the chart. */
const ABROAD = 0.78;
/** What each part of a name over the border costs it, in pixels of moving. */
const ASTRAY = 24;
/** Empty stage kept around whatever is framed, in px. */
const FRAME_MARGIN = 28;
const PHONE_MARGIN = 10;
/** A stage this narrow is a phone: seen from higher up, with smaller pins. */
const PHONE = 641;
const PIN_SIZE = 17;
const PHONE_PIN_SIZE = 11;
/** However tall a sheet grows, the land is framed in at least this share. */
const LEAST_FREE = 0.26;
/** On a wide screen the title stands to the left of the country. */
const TITLE_SPACE = 190;
/** The least width a district's stack of layers should be given. */
const STACK_WIDTH = 480;
/** A name may stand this far over the edge of its land. */
const NAME_ROOM = 18;
/** Below this width a panel is a bottom sheet; see src/styles/tokens.css. */
const COMPACT = "(max-width: 900px)";

/** The names on the water and the countries next door, by lon/lat. */
export const SEA_NAMES = [
  { id: "atlantic", name: "Atlantic Ocean", at: [14.6, -28.3] },
  { id: "indian", name: "Indian Ocean", at: [31.6, -32.4] },
  { id: "lesotho", name: "Lesotho", at: [28.25, -29.6] },
  { id: "eswatini", name: "Eswatini", at: [31.5, -26.55] },
  { id: "botswana", name: "Botswana", at: [23.4, -23.9] },
  { id: "zimbabwe", name: "Zimbabwe", at: [30.1, -20.6] },
  { id: "mozambique", name: "Mozambique", at: [33.3, -24.4] },
] as const satisfies { id: string; name: string; at: [number, number] }[];

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** What the reader is looking at, as the scene needs it. */
export interface ModelFocus {
  selected: ProvinceCode | null;
  district: string | null;
  depth: number;
  peel: number;
  layer: LandLayer;
}

/** Where an element comes to rest, whatever it is animating from. */
const restingBox = (el: HTMLElement) => {
  let left = 0;
  let top = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
    left += e.offsetLeft;
    top += e.offsetTop;
  }
  return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
};

/**
 * How much of the stage the chrome covers on each side. A bar, dock or panel
 * says which edge it holds with data-edge: one word, or two where a small
 * screen moves it ("right bottom" is a side panel that becomes a sheet, and
 * "none" holds no edge). Its resting box is read from layout, not from the
 * screen, so a panel still sliding in counts in full.
 */
export function chromeInsets(stage: HTMLElement): Insets {
  const box = restingBox;
  const frame = box(stage);
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const compact = window.matchMedia(COMPACT).matches;
  for (const el of document.querySelectorAll<HTMLElement>("[data-edge]")) {
    if (!el.offsetWidth || !el.offsetHeight) continue;
    const [wide, small = wide] = el.dataset.edge!.split(" ");
    const edge = (compact ? small : wide) as keyof Insets | "none";
    if (edge === "none") continue;
    const b = box(el);
    const covered = {
      top: b.bottom - frame.top,
      left: b.right - frame.left,
      right: frame.right - b.left,
      bottom: frame.bottom - b.top,
    }[edge];
    insets[edge] = Math.max(insets[edge], covered);
  }
  insets.bottom = Math.min(insets.bottom, stage.offsetHeight * (1 - LEAST_FREE) - insets.top);
  return insets;
}

export interface ModelScene {
  host: RefObject<HTMLDivElement | null>;
  labels: RefObject<Map<string, HTMLButtonElement>>;
  sliceLabels: RefObject<Map<string, HTMLButtonElement>>;
  leaders: RefObject<Map<string, SVGLineElement>>;
  seas: RefObject<Map<string, HTMLSpanElement>>;
  core: RefObject<SceneCore | null>;
  ready: boolean;
  settled: boolean;
  /** The land has its own surface and real heights. */
  dressed: boolean;
  relief: "loading" | "ready" | "failed";
  draped: boolean;
  failed: boolean;
  hover: string;
  turning: boolean;
  toggleTurning: () => void;
  zoom: (factor: number) => void;
  orbitBy: (azimuth: number, polar: number) => void;
  reframe: () => void;
  look: (preset: CameraPresetId) => void;
  /** The middle of what is on the table, for a clip to turn around. */
  pivot: () => THREE.Vector3 | null;
}

/** Everything the scene effect hands back to the component. */
interface Handles {
  frame: (options?: { direction?: THREE.Vector3; ms?: number }) => void;
  follow: () => void;
  /** Reads again what the page covers, without moving the camera. */
  remeasure: () => void;
  zoom: (factor: number) => void;
  orbitBy: (azimuth: number, polar: number) => void;
  drape: (textures: (THREE.Texture | null)[]) => void;
  pivot: () => THREE.Vector3 | null;
}

/**
 * The relief model behind the explorer: builds the pieces, keeps them, the
 * camera and the floating names in step with the store, and turns taps into
 * choices. The chrome around it belongs to ModelView; what is drawn belongs
 * to src/scene.
 *
 * `onPick` is told when a district is chosen on the model itself.
 */
export function useModelScene(focus: ModelFocus, onPick: () => void): ModelScene {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLButtonElement>());
  const sliceLabels = useRef(new Map<string, HTMLButtonElement>());
  const leaders = useRef(new Map<string, SVGLineElement>());
  const seas = useRef(new Map<string, HTMLSpanElement>());
  const core = useRef<SceneCore | null>(null);
  const handles = useRef<Handles | null>(null);
  const latest = useRef(focus);
  latest.current = focus;
  const picked = useRef(onPick);
  picked.current = onPick;

  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const [dressed, setDressed] = useState(false);
  const [relief, setRelief] = useState<ModelScene["relief"]>("loading");
  const [draped, setDraped] = useState(false);
  const [failed, setFailed] = useState(false);
  const [turning, setTurning] = useState(false);
  const [hover, setHover] = useState("");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const engine = createSceneCore({
      host: el,
      onFrame: (speed) => animate(speed),
      onResize: () => frame({ ms: 0 }),
    });
    if (!engine) {
      setFailed(true);
      return;
    }
    core.current = engine;
    const { renderer, scene, camera, controls } = engine;
    const reduced = prefersReducedMotion();
    let gone = false;

    // ── The pieces ──────────────────────────────────────────────────────
    const provinces = PROVINCE_SHAPES.map((p) => makePiece(p.code, p.code, p.geometry, false));
    const country = new THREE.Box3();
    for (const p of provinces) country.expandByObject(p.group);
    const centre = country.getCenter(new THREE.Vector3()).setY(0);
    const districts: Piece[] = [];
    const opened = new Set<string>();
    let dem: Awaited<ReturnType<typeof loadDem>> = null;
    let normals: THREE.Texture | null = null;
    let skin: THREE.Texture | null = null;
    let rasters: (THREE.Texture | null)[] = [];

    const dressPiece = (piece: Piece) =>
      piece.meshes.forEach((mesh, i) =>
        // Only the land has ridges to shade; see PLATE_RELIEF.
        dress(mesh, { map: i === 0 ? skin : rasters[i], normals: i === 0 ? normals : null }),
      );
    /** The points of a layer's surface that stand well clear of its edge. */
    const inland = new WeakMap<THREE.BufferGeometry, THREE.Vector3[]>();
    const inlandOf = (piece: Piece, geometry: THREE.BufferGeometry) => {
      const known = inland.get(geometry);
      if (known) return known;
      const at = geometry.getAttribute("position");
      const points = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i));
      const edge = (geometry.userData.edges as [number, number][]).map(([a]) => points[a]);
      const clear = 0.1 * Math.min(piece.size.x, piece.size.z);
      const kept = points.filter((p) => edge.every((e) => Math.hypot(e.x - p.x, e.z - p.z) > clear));
      // Not kept until the real heights are in.
      if (dem) inland.set(geometry, kept.length ? kept : points);
      return kept.length ? kept : points;
    };
    /** A point on a layer's surface part of the way to its near edge. */
    const inFront = (piece: Piece, layer: number) => {
      const { geometry, position } = piece.meshes[layer];
      const goal = camera.position.clone().sub(controls.target).setY(0);
      goal.setLength(0.3 * Math.min(piece.size.x, piece.size.z));
      const away = (p: THREE.Vector3) => Math.hypot(p.x - goal.x, p.z - goal.z);
      return inlandOf(piece, geometry)
        .reduce((best, p) => (away(p) < away(best) ? p : best))
        .clone()
        .add(position)
        .add(piece.group.position);
    };
    const place = (piece: Piece) => {
      piece.centre.sub(centre);
      piece.group.position.copy(piece.centre);
      piece.anchor.copy(piece.centre);
      scene.add(piece.group);
    };
    // Land next door: there to be seen, not to be chosen.
    const lesotho = makePiece("lesotho", "FS", LESOTHO, false);
    const eswatini = makePiece("eswatini", "MP", ESWATINI, false);
    const nextDoor = [lesotho, eswatini];
    [...provinces, ...nextDoor].forEach(place);
    const provinceOf = new Map(provinces.map((p) => [p.id, p]));
    const footprints = buildFootprints(provinces);
    for (const { outline } of footprints) scene.add(outline);
    // Names stand where a cartographer would put them, not at the middle of
    // a bounding box that may lie over the next province.
    const onMap = ([x, y]: [number, number]) =>
      new THREE.Vector3((x - MAP_WIDTH / 2) / 10, 0, (y - MAP_HEIGHT / 2) / 10);
    const nameAt = new Map(
      Object.entries(PROVINCE_NAMES_AT).map(([code, at]) => [code, onMap(project(at)).sub(centre)]),
    );
    const seaAt = SEA_NAMES.map(({ id, at }) => ({ id, point: onMap(project([...at])).sub(centre) }));
    /** Each province's outlines on the map, so its name can keep inside them. */
    const outlines = new Map(
      PROVINCE_SHAPES.map(({ code, geometry }) => [
        code as string,
        geometry.coordinates.map(([ring]) =>
          ring.map((at) => onMap(project(at as [number, number])).sub(centre)),
        ),
      ]),
    );
    /** One pin for each district with reviewed adverts, at its middle. */
    const pinned = DISTRICTS.filter((d) => noticesForDistrict(d.province, d.id).length).map(
      (d) => {
        const world = onMap(path.centroid(d.geometry));
        return { id: d.id, province: d.province, world, at: world.clone().sub(centre) };
      },
    );
    const pins = makePins(pinned.length);
    scene.add(pins.points);

    /** A province's districts are built the first time it is opened. */
    const open = (code: ProvinceCode | null) => {
      if (!code || opened.has(code)) return;
      opened.add(code);
      for (const d of DISTRICTS_BY_PROVINCE[code]) {
        const piece = makePiece(d.id, code, d.geometry, true);
        if (dem) raisePiece(piece, dem);
        dressPiece(piece);
        place(piece);
        districts.push(piece);
      }
      engine.castShadows();
    };

    void Promise.all([loadDem(), loadSkin()]).then(([grid, surface]) => {
      if (gone) return;
      dem = grid && softened(grid);
      skin = surface;
      if (grid) {
        for (const piece of [...provinces, ...nextDoor, ...districts]) raisePiece(piece, dem!);
        normals = normalTexture(dem!);
      }
      for (const piece of [...provinces, ...nextDoor, ...districts]) dressPiece(piece);
      for (const { meshes } of nextDoor)
        (meshes[0].material as THREE.MeshLambertMaterial).color.set(SCENE.abroad);
      setDressed(true);
      engine.castShadows();
      frame({ ms: 0 });
      // Shown once the land and its names have been drawn where they belong.
      arrive = () => {
        arrived = performance.now();
        setRelief(grid ? "ready" : "failed");
      };
    });

    // ── Where everything goes ───────────────────────────────────────────
    /** The pure function's inputs, read by both the framing and the frame
     *  loop, so what is drawn and what is aimed at cannot disagree. */
    const depthInput = (more = 0) => ({
      depth: stageDepth(
        Math.min(1, latest.current.depth + more),
        useExplorer.getState().selection,
      ),
      selection: useExplorer.getState().selection,
      provinces: provinces.map((p) => ({
        id: p.id as ProvinceCode,
        centre: [p.centre.x, p.centre.z] as [number, number],
      })),
      districts: districts.map((p) => ({
        id: p.id,
        province: p.province,
        centre: [p.centre.x, p.centre.z] as [number, number],
      })),
    });
    /** A quarter of the slider opens the country; provinces then open wider. */
    const chosenLift = (peel: number) => 2 + peel * 4;

    let flight: {
      from: THREE.Vector3;
      to: THREE.Vector3;
      targetFrom: THREE.Vector3;
      targetTo: THREE.Vector3;
      time: number;
      ms: number;
    } | null = null;
    /** The reader has moved the camera; leave it where they put it. */
    let held = false;
    /** The drag under way turns the land, rather than zooming or sliding it. */
    let turning = false;
    /** Where the title and its words end, so no sea is lettered across them. */
    let words = { right: 0, bottom: 0 };
    let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
    /** The top right corner of the key, which holds the bottom left. */
    let key = { right: 0, top: Infinity };
    /** Space kept free at the left for words that stand beside the land, at
     *  the top for words that stand over it, and at the bottom for the key. */
    let beside = 0;
    let above = 0;
    let below = 0;

    const measure = () => {
      insets = chromeInsets(el);
      const box = restingBox(el);
      const title = [
        ...(el.parentElement?.querySelectorAll<HTMLElement>(".stage-title > *") ?? []),
      ].map(restingBox);
      words = {
        right: Math.max(0, ...title.map((r) => r.right - box.left + 40)),
        bottom: Math.max(0, ...title.map((r) => r.bottom - box.top + 12)),
      };
      const plate = el.parentElement?.querySelector<HTMLElement>(".stage-key");
      const held = plate?.offsetWidth ? restingBox(plate) : null;
      key = held
        ? { right: held.right - box.left + 12, top: held.top - box.top - 12 }
        : { right: 0, top: Infinity };
      above = below = 0;
      const tags =
        Math.max(0, ...[...sliceLabels.current.values()].map((n) => n.offsetWidth)) * 1.1;
      // The layers' tags stand between the words and the stack, where the
      // window is wide enough for all three.
      const room = el.clientWidth - insets.right - tags - STACK_WIDTH;
      beside = latest.current.district
        ? tags + Math.max(0, Math.min(words.right - 40, room))
        : latest.current.selected || window.matchMedia(COMPACT).matches
          ? 0
          : TITLE_SPACE;
      // Where it is not, the stack stands under the words instead.
      if (latest.current.district && !matchMedia(COMPACT).matches && insets.left + beside < words.right - 40)
        above = Math.max(0, words.bottom - insets.top);
      offsetView();
    };
    /** Aims the camera at the middle of the space the page leaves free. */
    const offsetView = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 1 || h < 1) return;
      camera.setViewOffset(
        w,
        h,
        (insets.right - insets.left - beside) / 2,
        (insets.bottom + below - insets.top - above) / 2,
        w,
        h,
      );
      camera.updateProjectionMatrix();
    };

    /** The outermost points of each piece the choice puts on the table. */
    const subject = (): THREE.Vector3[][] => {
      const { selected, district, peel } = latest.current;
      open(selected);
      const transforms = pieceTransforms(depthInput());
      const child = districts.find((p) => p.id === district && p.province === selected);
      const pieces = child
        ? [child]
        : selected
          ? districts.filter((p) => p.province === selected)
          : provinces;
      return pieces.map((p) => {
        const t = transforms.get(p.id);
        const lift = child ? chosenLift(peel) : (t?.lift ?? 0);
        const top =
          lift + (selected ? sliceHeight(LAND_LAYERS.length - 1, child ? peel : (t?.layerGap ?? 0)) : 0);
        const foot = child ? lift : 0;
        const x = p.centre.x + (t?.offsetX ?? 0);
        const z = p.centre.z + (t?.offsetZ ?? 0);
        return reachOf(p).flatMap((r) => [
          new THREE.Vector3(x + r.x, foot, z + r.z),
          new THREE.Vector3(x + r.x, top + r.y, z + r.z),
        ]);
      });
    };

    /** The view that holds the whole subject, looking this way. */
    const fitted = (looking: THREE.Vector3, points = subject().flat()) => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const margin = 2 * (w < PHONE ? PHONE_MARGIN : FRAME_MARGIN);
      return fitView(points, looking, camera.fov, w / h, {
        width: (w - insets.left - insets.right - margin - beside) / w,
        height: (h - insets.top - insets.bottom - margin - above - below) / h,
      });
    };
    /** Would this view put land, or its names, under the title or the key? */
    const underWords = (
      looking: THREE.Vector3,
      { target, distance }: ReturnType<typeof fitView>,
      pieces: THREE.Vector3[][],
    ) => {
      const eye = camera.clone();
      eye.position.copy(target).addScaledVector(looking, distance);
      eye.lookAt(target);
      eye.updateMatrixWorld();
      return pieces.some((points) => {
        const at = points.map((p) => projectToScreen(p, eye, el.clientWidth, el.clientHeight));
        const under = (s: { x: number; y: number }) =>
          (s.x < words.right - 16 && s.y - NAME_ROOM < words.bottom) ||
          (s.x < key.right && s.y > key.top);
        return at.some(under);
      });
    };
    /** An opened province fills the stage, and the title stands on the same
     *  stage. Gives up whatever width and height keep the two apart and still
     *  show the land at its largest. */
    const standClear = (looking: THREE.Vector3) => {
      if (!latest.current.selected || latest.current.district || matchMedia(COMPACT).matches) return;
      const pieces = subject();
      const points = pieces.flat();
      const most = clearance();
      let best = { ...most.stacked, distance: Infinity };
      for (let i = 0; i <= 5; i++)
        for (let j = 0; j <= 5; j++)
          for (let k = 0; k <= 5; k++) {
            beside = (most.beside * i) / 5;
            above = (most.stacked.above * j) / 5;
            below = (most.stacked.below * k) / 5;
            offsetView();
            const fit = fitted(looking, points);
            if (fit.distance < best.distance && !underWords(looking, fit, pieces))
              best = { beside, above, below, distance: fit.distance };
          }
      ({ beside, above, below } = best);
      offsetView();
    };
    /** The space to give up so that nothing can meet the title or the key,
     *  whichever way the land is turned. */
    const clearance = () => {
      const w = el.clientWidth - insets.left - insets.right;
      const h = el.clientHeight - insets.top - insets.bottom;
      const stacked = {
        beside: 0,
        above: Math.max(0, words.bottom - insets.top),
        below: Math.max(0, el.clientHeight - insets.bottom - key.top),
      };
      const side = Math.max(0, Math.max(words.right, key.right) - insets.left);
      const roomBeside = Math.min(w - side, h);
      const roomBetween = Math.min(w, h - stacked.above - stacked.below);
      return {
        stacked,
        beside: side,
        anyWay: roomBeside > roomBetween ? { beside: side, above: 0, below: 0 } : stacked,
      };
    };
    /** The reader has only turned the land, not zoomed or moved it, so the
     *  camera backs off or closes in to keep all of it in the frame. */
    let turned = false;
    const keepInFrame = (speed: number) => {
      const away = camera.position.clone().sub(controls.target);
      if (beside && !latest.current.selected) {
        // Turned on end, the land is tall enough to run under the words, and
        // narrow enough to stand clear of them.
        const home = presetDirection(DEFAULT_PRESET, false);
        const turn = Math.abs(Math.sin(Math.atan2(away.x, away.z) - Math.atan2(home.x, home.z)));
        const most = Math.min(words.right, el.clientWidth * 0.34);
        const want = TITLE_SPACE + Math.max(0, most - TITLE_SPACE) * turn;
        beside += (want - beside) * Math.min(1, speed);
        offsetView();
      } else if (
        latest.current.selected &&
        !latest.current.district &&
        !matchMedia(COMPACT).matches
      ) {
        const want = clearance().anyWay;
        beside += (want.beside - beside) * Math.min(1, speed);
        above += (want.above - above) * Math.min(1, speed);
        below += (want.below - below) * Math.min(1, speed);
        offsetView();
      }
      const { target, distance } = fitted(away.clone().normalize());
      const gap = distance - away.length();
      const shift = target.sub(controls.target);
      if (Math.abs(gap) < 0.02 && shift.length() < 0.02) return false;
      const step = Math.min(1, speed);
      controls.target.addScaledVector(shift, step);
      camera.position.copy(controls.target).add(away.setLength(away.length() + gap * step));
      return true;
    };

    const frame: Handles["frame"] = ({ direction, ms = FLIGHT_MS } = {}) => {
      measure();
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 1 || h < 1) return;
      const phone = w < PHONE;
      const looking = direction ?? presetDirection(DEFAULT_PRESET, phone);
      (pins.points.material as THREE.PointsMaterial).size = phone ? PHONE_PIN_SIZE : PIN_SIZE;
      standClear(looking);
      const { target, distance } = fitted(looking);
      const to = target.clone().addScaledVector(looking, distance);
      held = false;
      turned = false;
      flight = {
        from: camera.position.clone(),
        to,
        targetFrom: controls.target.clone(),
        targetTo: target,
        time: performance.now(),
        ms,
      };
      // Names step aside for a long move and return where it lands, rather
      // than jostling for room all the way there.
      if (ms >= FLIGHT_MS && !reduced) el.dataset.flying = "";
      engine.wake();
    };
    /** Keeps the subject in frame while a slider moves it, at the angle the
     *  reader has chosen, unless they have taken the camera. */
    const follow = () => {
      if (held) return;
      frame({
        direction: (flight ? flight.to.clone().sub(flight.targetTo) : camera.position.clone().sub(controls.target)).normalize(),
        ms: FOLLOW_MS,
      });
    };
    const take = () => {
      flight = null;
      delete el.dataset.flying;
      held = true;
      turned = false;
    };

    // ── The arrival ─────────────────────────────────────────────────────
    // The page has been showing a photograph of the model in this very pose
    // (.model-poster). The model takes its place, then breathes once: the
    // provinces part and close again, which says what the slider is for.
    let arrived = Infinity;
    let arrive: (() => void) | null = null;
    /** Frames drawn in place before it is shown. Names are measured in one
     *  and fitted in the next, by the camera as it was last drawn. */
    let rehearsals = 3;
    const breathing = (now: number) =>
      !reduced &&
      now - arrived < BREATH_MS &&
      latest.current.depth === 0 &&
      !latest.current.selected;
    const breath = (now: number) => {
      if (!breathing(now) || now < arrived) return 0;
      return BREATH_DEPTH * Math.sin((Math.PI * (now - arrived)) / BREATH_MS) ** 2;
    };

    /** The slider moves with the breath, so it is seen to be what does it. */
    let breathed = false;
    const showDepth = (depth: number) => {
      const slider = el.parentElement?.querySelector<HTMLInputElement>(".anatomy-slider input");
      if (!slider) return;
      slider.value = String(depth);
      slider.parentElement?.style.setProperty("--at", String(depth));
    };

    // ── Names ───────────────────────────────────────────────────────────
    // Whether a name can be read depends on what else is next to it, so each
    // one queues here and applyLabels settles the frame as a whole.
    const pending: {
      node: HTMLButtonElement;
      id: string;
      x: number;
      y: number;
      visible: boolean;
      rank: number;
      /** Lettered across its point, or standing just above it. */
      across: boolean;
    }[] = [];
    const queueLabel = (
      id: string,
      point: THREE.Vector3,
      visible: boolean,
      rank = 0,
      across = false,
    ) => {
      const node = labels.current.get(id);
      if (!node) return;
      const s = projectToScreen(point, camera, el.clientWidth, el.clientHeight);
      // A name whose land is off the stage goes with it, instead of piling
      // up along the edge.
      const inside =
        s.x > insets.left - 20 &&
        s.x < el.clientWidth - insets.right + 20 &&
        s.y > insets.top - 20 &&
        s.y < el.clientHeight - insets.bottom + 20;
      pending.push({ node, id, x: s.x, y: s.y, visible: visible && !s.behind && inside, rank, across });
    };
    // Measured only while drawn in full. Measuring a dot would say it fits,
    // turn it back into a name, collide, and flicker between the two.
    const labelSizes = new Map<string, { width: number; height: number }>();
    let pinsAt: THREE.Vector3[] = [];
    const nudges = new Map<string, [number, number]>();
    let lettered = new Set<string>();
    interface Lettering {
      x: number;
      y: number;
      w: number;
      h: number;
    }
    /** Names are settled as the model arrives, and ride the breath as they are. */
    const riding = () => arrived < Infinity && breathing(performance.now()) && lettered.size > 0;
    /** How far a name steps aside so it does not cover a pin, in px, or null
     *  where the pins leave it no room at all. */
    const beam = new THREE.Raycaster();
    const level = new THREE.Plane(new THREE.Vector3(0, 1, 0));
    const met = new THREE.Vector3();
    /** Whether a spot on the stage is over this province, wherever it stands. */
    const over = (piece: Piece, x: number, y: number) => {
      const spot = new THREE.Vector2((x / el.clientWidth) * 2 - 1, 1 - (y / el.clientHeight) * 2);
      beam.setFromCamera(spot, camera);
      level.constant = -(piece.group.position.y + PLATE_RISE);
      if (!beam.ray.intersectPlane(level, met)) return false;
      met.sub(piece.group.position).add(piece.centre);
      return (outlines.get(piece.id) ?? []).some((ring) => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [a, b] = [ring[i], ring[j]];
          if (a.z > met.z !== b.z > met.z && met.x < ((b.x - a.x) * (met.z - a.z)) / (b.z - a.z) + a.x)
            inside = !inside;
        }
        return inside;
      });
    };
    const clearOfPins = (
      id: string,
      x: number,
      y: number,
      w: number,
      h: number,
      marks: { x: number; y: number }[],
      names: Lettering[] = [],
      home?: Piece,
    ): [number, number] | null => {
      if (riding()) return nudges.get(id) ?? null;
      const room = (el.clientWidth < PHONE ? PHONE_PIN_SIZE : PIN_SIZE) / 2 + (w > 60 ? 3 : 1);
      const was = nudges.get(id) ?? [0, 0];
      let best: [number, number] = [0, 0];
      let least = Infinity;
      const [far, high] = [Math.max(w * 0.5, 26), Math.max(h, 26)];
      for (let dy = -high; dy <= high; dy += w > 60 ? 4 : 2)
        for (let dx = -far; dx <= far; dx += far / (w > 60 ? 6 : 13)) {
          // Near its own place, and near where it stands now, so a name does
          // not hop from side to side as the land turns.
          const cost = Math.hypot(dx * 0.8, dy) + 0.4 * Math.hypot(dx - was[0], dy - was[1]);
          if (cost >= least) continue;
          if (
            marks.some(
              (m) =>
                Math.abs(m.x - x - dx) < w / 2 + room && Math.abs(m.y - y - dy) < h / 2 + room,
            ) ||
            names.some(
              (n) =>
                Math.abs(n.x - x - dx) < (w + n.w) / 2 + 6 && Math.abs(n.y - y - dy) < (h + n.h) / 2 + 2,
            )
          )
            continue;
          // A name over the border names the wrong province.
          const astray = home
            ? [0, -0.4, 0.4].filter((k) => !over(home, x + dx, y + dy + k * h)).length * ASTRAY
            : 0;
          if (cost + astray >= least) continue;
          least = cost + astray;
          best = [dx, dy];
        }
      // On a phone the short form is there for a name that would run out of its
      // province at both ends.
      const spills =
        home &&
        el.clientWidth < PHONE &&
        w > 60 &&
        [-0.42, 0.42].every((k) => !over(home, x + best[0] + k * w, y + best[1]));
      if (least === Infinity || spills) {
        nudges.delete(id);
        return null;
      }
      const glide = reduced || !nudges.has(id) ? 1 : 0.3;
      const next: [number, number] = [
        was[0] + (best[0] - was[0]) * glide,
        was[1] + (best[1] - was[1]) * glide,
      ];
      if (Math.hypot(best[0] - next[0], best[1] - next[1]) > 0.4) engine.wake();
      nudges.set(id, next);
      return next;
    };
    const applyLabels = () => {
      if (arrive && !flight) nudges.clear();
      const marks = pinsAt.map((p) => projectToScreen(p, camera, el.clientWidth, el.clientHeight));
      for (const { node, id } of pending) {
        if (node.classList.contains("is-dot")) continue;
        const { offsetWidth, offsetHeight } = node;
        if (offsetWidth && offsetHeight)
          labelSizes.set(id, { width: offsetWidth, height: offsetHeight });
      }
      const free = {
        width: el.clientWidth - insets.left - insets.right,
        height: el.clientHeight - insets.top - insets.bottom,
      };
      const cramped = new Set<string>();
      const written: Lettering[] = [];
      const { shown } = placeLabels(
        pending
          .filter((entry) => entry.visible)
          // The strongest name first, so each later one can step round it.
          .sort((a, b) => b.rank - a.rank)
          .map((entry) => {
            const { width: w, height: h } = labelSizes.get(entry.id) ?? { width: 110, height: 24 };
            // The box includes a 44 px target; only the lettering must clear.
            if (entry.across) {
              const lettering = { w: w - 12, h: h * 0.55 };
              const aside = clearOfPins(entry.id, entry.x, entry.y + 2, lettering.w, lettering.h, marks, written, provinceOf.get(entry.id));
              if (!aside) cramped.add(entry.id);
              entry.x += aside?.[0] ?? 0;
              entry.y += aside?.[1] ?? 0;
              if (aside) written.push({ x: entry.x, y: entry.y + 2, ...lettering });
            }
            // Clamped before the collision test: a name pulled in from the
            // edge can land on its neighbour.
            const p = clampLabelPoint(
              entry.x - insets.left,
              entry.y - insets.top + (entry.across ? h / 2 : 0),
              w,
              h,
              free.width,
              free.height,
            );
            entry.x = p.x + insets.left;
            entry.y = p.y + insets.top;
            // Names compete for room by their lettering. The 44 px target
            // round each is invisible and may lie over a neighbour's.
            const slack = entry.across ? h * 0.22 : 0;
            return {
              id: entry.id,
              x: entry.x,
              y: entry.y - slack,
              width: w,
              height: h - 2 * slack,
              rank: entry.rank,
            };
          })
          .filter((box) => !cramped.has(box.id)),
        labelCap(el.clientWidth),
      );
      // Names keep their form through the breath, rather than swapping for a
      // short one and back again.
      const drawn = riding() ? lettered : new Set(shown);
      lettered = drawn;
      for (const entry of pending) {
        // The mark sits on the land itself, where the name would have pointed.
        if (!drawn.has(entry.id)) {
          // A short form still keeps off the pins.
          const aside =
            entry.across &&
            entry.visible &&
            clearOfPins(
              `${entry.id}-short`,
              entry.x,
              entry.y - (labelSizes.get(entry.id)?.height ?? 24) / 2,
              22,
              12,
              marks,
              written,
              provinceOf.get(entry.id),
            );
          if (aside) {
            entry.x += aside[0];
            entry.y += aside[1];
            const tall = labelSizes.get(entry.id)?.height ?? 24;
            written.push({ x: entry.x, y: entry.y - tall / 2, w: 26, h: 16 });
          }
          entry.y += entry.across
            ? (entry.node.offsetHeight - (labelSizes.get(entry.id)?.height ?? 24)) / 2
            : 22;
        }
        entry.node.style.transform = `translate(${entry.x}px,${entry.y}px) translate(-50%,-100%)`;
        entry.node.style.opacity = entry.visible ? "1" : "0";
        entry.node.classList.toggle("is-dot", entry.visible && !drawn.has(entry.id));
        // A dot is still the piece's control: tappable and focusable, or
        // the overflow would be land nobody can reach.
        entry.node.style.pointerEvents = entry.visible ? "auto" : "none";
        entry.node.tabIndex = entry.visible ? 0 : -1;
      }
      pending.length = 0;
    };

    /** The four layer names, spread down the left of an opened stack. */
    const nameLayers = (piece: Piece | undefined) => {
      if (!piece) {
        for (const node of sliceLabels.current.values()) {
          node.style.opacity = "0";
          node.style.pointerEvents = "none";
          node.tabIndex = -1;
        }
        for (const line of leaders.current.values()) line.style.opacity = "0";
        return;
      }
      const w = el.clientWidth;
      const h = el.clientHeight;
      const entries = LAND_LAYERS.map((layer, i) => {
        const mesh = piece.meshes[i];
        // Where the layer's own left edge is on screen, whichever way the
        // model has been turned.
        let edge = { x: Infinity, y: 0 };
        for (const reach of reachOf(piece)) {
          const s = projectToScreen(edgeAt(piece, i, reach), camera, w, h);
          if (s.x < edge.x) edge = s;
        }
        return { id: layer.id, visible: mesh.visible, ...edge };
      });
      const tall = Math.max(...[...sliceLabels.current.values()].map((n) => n.offsetHeight));
      if (!tall) {
        for (const line of leaders.current.values()) line.style.opacity = "0";
        return;
      }
      const gap = tall + 8;
      const lefts = entries.map((entry) => {
        const width = sliceLabels.current.get(entry.id)?.offsetWidth ?? 0;
        return Math.max(insets.left + 12, entry.x - 44 - width);
      });
      // A name that reaches the title starts under it, and one that reaches
      // the source note stops above it. The others are free to pass.
      const last = entries.length - 1;
      const ys = spacedLabels(
        entries.map((e) => e.y - gap / 2),
        Math.max(
          insets.top + 12,
          ...lefts.map((left, i) => (left < words.right - 28 ? words.bottom - i * gap : 0)),
        ),
        Math.min(
          h - insets.bottom,
          ...lefts.map((left, i) => (left < key.right ? key.top + (last - i) * gap : Infinity)),
        ) - gap,
        gap,
      );
      entries.forEach((entry, i) => {
        const node = sliceLabels.current.get(entry.id);
        const line = leaders.current.get(entry.id);
        if (!node || !line) return;
        const right = lefts[i] + node.offsetWidth;
        node.style.transform = `translate(${right - node.offsetWidth}px,${ys[i]}px)`;
        node.style.opacity = entry.visible ? "1" : "0";
        node.style.pointerEvents = entry.visible ? "auto" : "none";
        node.tabIndex = entry.visible ? 0 : -1;
        line.style.opacity = entry.visible ? "1" : "0";
        line.setAttribute("x1", String(right));
        line.setAttribute("y1", String(ys[i] + gap / 2 - 2));
        line.setAttribute("x2", String(entry.x));
        line.setAttribute("y2", String(entry.y));
      });
    };

    // ── The frame loop ──────────────────────────────────────────────────
    let openingDone = false;
    let rippleFor: string | null = null;
    let rippleAt = 0;
    let peelFor: string | null = null;
    let peelAt = 0;
    const RIPPLE_MS = 420;
    const PEEL_STEP_MS = 90;
    /** How long a district waits before leaving: its distance from the
     *  middle of its province, as a share of the province's size. */
    const rippleDelay = (piece: Piece) => {
      const parent = provinces.find((p) => p.id === piece.province);
      if (!parent || reduced) return 0;
      const reach = Math.max(parent.size.x, parent.size.z) / 2 || 1;
      return (
        Math.min(
          1,
          Math.hypot(piece.centre.x - parent.centre.x, piece.centre.z - parent.centre.z) / reach,
        ) * RIPPLE_MS
      );
    };
    const hoverLift = new Map<string, number>();
    const liftFor = (id: string, hovered: boolean, speed: number) => {
      const was = hoverLift.get(id) ?? 0;
      const next = was + ((hovered ? 1.1 : 0) - was) * Math.min(1, speed * 1.6);
      hoverLift.set(id, Math.abs(next) < 1e-3 ? 0 : next);
      return next;
    };
    /** Eases a number toward its goal and reports whether it is still moving. */
    const toward = (from: number, to: number, speed: number): [number, boolean] =>
      Math.abs(to - from) < 1e-3 ? [to, from !== to] : [from + (to - from) * speed, true];
    const setVeil = (mesh: THREE.Mesh, to: number, speed: number) => {
      const [value] = toward(veilOf(mesh).value, to, speed);
      veilOf(mesh).value = value;
      veilOf(wallOf(mesh)).value = value;
    };
    const glow = (mesh: THREE.Mesh, colour: string, amount: number) => {
      const material = mesh.material as THREE.MeshLambertMaterial;
      material.emissive.set(colour);
      material.emissiveIntensity = amount;
    };
    let hovering: { id: string; layer: string } | null = null;

    const animate = (speed: number) => {
      const now = performance.now();
      const state = latest.current;
      const store = useExplorer.getState();
      const solo = store.isolate ? isolatedDistrict(store.selection) : null;
      open(state.selected);
      const posed = depthInput(breath(now));
      const transforms = pieceTransforms(posed);
      const apart = state.selected ? 0 : posed.depth;
      if (breathing(now) || breathed) showDepth(state.depth + breath(now));
      breathed = breathing(now);
      let moved = breathing(now);

      // Opening a province starts a ripple: districts leave it from the
      // middle outwards. Choosing a district opens its layers from the floor.
      if (state.selected !== rippleFor) {
        rippleFor = state.selected;
        rippleAt = now;
        if (!reduced)
          for (const d of districts)
            if (d.province === state.selected) d.group.position.copy(d.centre);
      }
      if (state.district !== peelFor) {
        peelFor = state.district;
        peelAt = now;
      }

      const lit = provinces.find((p) => p.id === state.selected);
      if (lit) {
        const reach = Math.max(lit.size.x, lit.size.z) + 6;
        engine.lightUpon(lit.centre.x, lit.centre.z, Math.min(SHADOW_REACH, reach));
      } else engine.lightUpon(0, 0, SHADOW_REACH);

      for (const p of provinces) {
        const t = transforms.get(p.id);
        const shown = p.id !== state.selected && (!solo || p.id === solo.province);
        if (p.group.visible !== shown) moved = true;
        p.group.visible = shown;
        const before = p.group.position.clone();
        p.group.position.lerp(
          new THREE.Vector3(
            p.centre.x + (state.selected ? 0 : (t?.offsetX ?? 0)),
            0,
            p.centre.z + (state.selected ? 0 : (t?.offsetZ ?? 0)),
          ),
          speed,
        );
        const hovered = !state.selected && p.id === hovering?.id;
        p.group.position.y = liftFor(p.id, hovered, speed);
        const [scale, scaling] = toward(p.group.scale.y, state.selected ? RESTING_HEIGHT : 1, speed);
        p.group.scale.y = scale;
        if (scaling || before.distanceToSquared(p.group.position) > 1e-6) moved = true;
        seat(p);
        setVeil(p.meshes[0], state.selected ? 1 : 0, speed);
        glow(p.meshes[0], engine.accent(), hovered ? 0.1 : 0);
        const at = nameAt.get(p.id) ?? p.centre;
        queueLabel(
          p.id,
          new THREE.Vector3(
            at.x + p.group.position.x - p.centre.x,
            p.group.position.y + p.crown + 0.4,
            at.z + p.group.position.z - p.centre.z,
          ),
          !state.selected,
          labelRank({ hovered, area: p.size.x * p.size.z }),
          true,
        );
      }
      const [rest, resting] = toward(
        lesotho.group.scale.y,
        // As the provinces part they lie down with the rest of the chart, so
        // they are not left standing inside the Free State or Mpumalanga.
        state.selected ? RESTING_HEIGHT : 1 - (1 - RESTING_HEIGHT) * Math.min(1, apart * 2),
        speed,
      );
      for (const piece of nextDoor) {
        piece.group.scale.y = rest;
        piece.group.visible = !solo;
        setVeil(piece.meshes[0], state.selected ? 1 : ABROAD + (1 - ABROAD) * Math.min(1, apart * 2), speed);
        seat(piece);
      }
      // A layer in its neighbour's shadow would change colour, and there the
      // colour is the measurement.
      engine.shadeLand(state.district ? 0.3 : 1);
      if (resting) moved = true;
      for (const { id, outline } of footprints) outline.visible = id === state.selected;

      let chosenPiece: Piece | undefined;
      for (const p of districts) {
        const t = transforms.get(p.id);
        const shown = p.province === state.selected && (!solo || p.id === solo.district);
        if (p.group.visible !== shown) moved = true;
        p.group.visible = shown;
        if (!shown) {
          queueLabel(p.id, p.centre, false);
          continue;
        }
        const chosen = p.id === state.district;
        if (chosen) chosenPiece = p;
        const quiet = state.district !== null && !chosen;
        const hovered = !chosen && p.id === hovering?.id;
        const goal = new THREE.Vector3(
          p.centre.x + (t?.offsetX ?? 0),
          (chosen ? chosenLift(state.peel) : (t?.lift ?? 0)) + liftFor(p.id, hovered, speed),
          p.centre.z + (t?.offsetZ ?? 0),
        );
        if (now - rippleAt >= rippleDelay(p)) {
          if (p.group.position.distanceToSquared(goal) > 1e-6) moved = true;
          p.group.position.lerp(goal, speed);
        } else engine.wake();
        const [scale, scaling] = toward(p.group.scale.y, quiet ? NEIGHBOUR_HEIGHT : 1, speed);
        p.group.scale.y = scale;
        if (scaling) moved = true;
        seat(p);
        p.meshes.forEach((mesh, i) => {
          const layer = LAND_LAYERS[i];
          const visible = !chosen || !store.hidden.has(layer.id);
          if (mesh.visible !== visible) moved = true;
          mesh.visible = visible;
          const level = stackLevel(i);
          const want = sliceHeight(level, chosen ? state.peel : (t?.layerGap ?? 0));
          // The top layer first, each one a beat after the one above it, so
          // no layer ever rises through another.
          if (!chosen || reduced || now - peelAt >= i * PEEL_STEP_MS) {
            const [y, sliding] = toward(mesh.position.y, want, speed);
            mesh.position.y = y;
            if (sliding) moved = true;
          } else engine.wake();
          setVeil(mesh, quiet ? 1 : 0, speed);
          const read = chosen && state.layer === layer.id;
          const pointed = hovering?.id === p.id && (!chosen || hovering.layer === layer.id);
          glow(mesh, SLABS[layer.id], read ? 0.16 : pointed ? 0.1 : 0);
          glow(wallOf(mesh), SLABS[layer.id], read ? 0.45 : pointed ? 0.2 : 0);
        });
        p.anchor.copy(p.group.position);
        p.anchor.y += p.crown * p.group.scale.y + (chosen ? p.meshes[0].position.y - sliceHeight(3, 0) : 0) + 0.4;
        queueLabel(
          p.id,
          p.anchor,
          !state.district || chosen,
          labelRank({ selected: chosen, hovered, area: p.size.x * p.size.z }),
        );
      }

      // Pins ride on whatever they mark. In an opened district the pin stands
      // on the layer it belongs to, towards the reader, where that layer shows.
      const riders = new Map(
        (state.selected ? districts : provinces).map((p) => [state.selected ? p.id : p.province, p]),
      );
      const register = LAND_LAYERS.length - 1;
      pinsAt = state.district
        ? chosenPiece?.meshes[register].visible && pinned.some((pin) => pin.id === state.district)
          ? [inFront(chosenPiece, register)]
          : []
        : pinned.flatMap((pin) => {
          if (state.selected && pin.province !== state.selected) return [];
          const ride = riders.get(state.selected ? pin.id : pin.province);
          if (!ride) return [];
          const height =
            (PLATE_RISE + landHeight(dem, pin.world.x, pin.world.z)) * ride.group.scale.y;
          return new THREE.Vector3(
            pin.at.x + ride.group.position.x - ride.centre.x,
            ride.group.position.y + height,
            pin.at.z + ride.group.position.z - ride.centre.z,
          );
      });
      pins.show(pinsAt);

      if (flight) {
        const t = reduced || flight.ms === 0 ? 1 : Math.min(1, (now - flight.time) / flight.ms);
        const e = easeOut(t);
        camera.position.lerpVectors(flight.from, flight.to, e);
        controls.target.lerpVectors(flight.targetFrom, flight.targetTo, e);
        if (t === 1) {
          flight = null;
          delete el.dataset.flying;
        }
      }
      camera.updateMatrixWorld();
      nameLayers(chosenPiece);
      applyLabels();
      for (const { id, point } of seaAt) {
        const node = seas.current.get(id);
        if (!node) continue;
        // Two of them are land, and high; the rest is lettered on the chart.
        const land = nextDoor.find((piece) => piece.id === id);
        if (land) point.y = land.crown;
        const s = projectToScreen(point, camera, el.clientWidth, el.clientHeight);
        node.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`;
        // Land that has moved would print its neighbours' names over itself.
        const over = s.x < words.right && s.y < words.bottom;
        // A name the edge of the screen would cut is left out whole.
        const half = node.offsetWidth / 2 + 8;
        const cut = s.x < half || s.x > el.clientWidth - half;
        const clear = over || cut ? 0 : 1 - Math.min(1, state.depth / 0.12);
        node.style.opacity = state.selected || s.behind ? "0" : String(clear);
      }
      if (moved) {
        engine.castShadows();
        engine.wake();
      }
      if (!flight && arrive) {
        if (rehearsals-- > 0) engine.wake();
        else {
          arrive();
          arrive = null;
        }
      }
      if (!flight && !openingDone && now >= arrived && !breathing(now)) {
        openingDone = true;
        setSettled(true);
      }
      if (turned && !flight && keepInFrame(speed)) engine.wake();
      if (!flight) {
        const matched = presetFor(camera.position.clone().sub(controls.target), 4);
        if (useExplorer.getState().cameraPreset !== matched)
          useExplorer.setState({ cameraPreset: matched });
      }
    };

    // ── Picking ─────────────────────────────────────────────────────────
    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let start: { x: number; y: number } | null = null;
    const hitAt = (x: number, y: number) => {
      normalisedPointer(x, y, renderer.domElement.getBoundingClientRect(), mouse);
      ray.setFromCamera(mouse, camera);
      return firstHit(ray, pickableMeshes(provinces, districts, latest.current.selected));
    };
    const fingers = new Set<number>();
    const down = (e: PointerEvent) => {
      fingers.add(e.pointerId);
      turning = e.button === 0 && fingers.size === 1 && !(e.ctrlKey || e.metaKey || e.shiftKey);
      start = { x: e.clientX, y: e.clientY };
      controls.autoRotate = false;
      setTurning(false);
    };
    const move = (e: PointerEvent) => {
      engine.wake();
      if (start && !isTap(start, { x: e.clientX, y: e.clientY })) {
        // A second finger pinches, and another button slides: both choose a
        // distance, which is then left alone.
        const keep = turning && (turned || !held);
        take();
        turned = keep;
        // The land passing under a moving hand is not being pointed at.
        hovering = null;
        setHover("");
        el.style.cursor = "grabbing";
        return;
      }
      if (e.pointerType === "touch") return;
      const data = hitAt(e.clientX, e.clientY)?.object.userData;
      hovering = data ? { id: data.id, layer: data.layer } : null;
      el.style.cursor = hovering ? "pointer" : "grab";
      setHover(hovering?.id ?? "");
    };
    const up = (e: PointerEvent) => {
      const tapped = isTap(start, { x: e.clientX, y: e.clientY });
      start = null;
      fingers.delete(e.pointerId);
      if (!tapped) return;
      const data = hitAt(e.clientX, e.clientY)?.object.userData;
      if (!data) return;
      const store = useExplorer.getState();
      if (!latest.current.selected) {
        store.selectProvince(data.province);
        return;
      }
      if (latest.current.district !== data.id) {
        store.setHidden(new Set());
        // A tap on closed ground is a tap on the place, not on the layer
        // that happens to be on top; keep whichever one is being read.
        const layer = latest.current.layer;
        if (layer === "opportunity") store.selectDistrict(data.province, data.id);
        else store.selectLayer(data.province, data.id, layer);
      } else if (data.layer === "opportunity") store.selectDistrict(data.province, data.id);
      else store.selectLayer(data.province, data.id, data.layer);
      picked.current();
    };
    const leave = (e: PointerEvent) => {
      engine.wake();
      start = null;
      fingers.delete(e.pointerId);
      hovering = null;
      setHover("");
    };
    const wheel = () => take();
    const canvas = renderer.domElement;
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", leave);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("wheel", wheel, { passive: true });

    // Names lie over the land. A tap on one is a choice, but a drag or a
    // scroll that starts there is meant for the land underneath.
    const stage = el.parentElement ?? el;
    const onName = (e: Event) => (e.target as Element).closest?.(".anatomy-label");
    let grabbed: PointerEvent | null = null;
    const nameDown = (e: PointerEvent) => {
      if (onName(e)) grabbed = e;
    };
    const nameMove = (e: PointerEvent) => {
      if (!grabbed || e.pointerId !== grabbed.pointerId) return;
      const from = grabbed;
      if (isTap({ x: from.clientX, y: from.clientY }, { x: e.clientX, y: e.clientY })) return;
      grabbed = null;
      // The canvas takes hold of the pointer, so letting go chooses nothing.
      canvas.dispatchEvent(new PointerEvent("pointerdown", from));
    };
    const nameUp = () => {
      grabbed = null;
    };
    const nameWheel = (e: WheelEvent) => {
      if (!onName(e)) return;
      e.preventDefault();
      canvas.dispatchEvent(new WheelEvent("wheel", e));
    };
    stage.addEventListener("pointerdown", nameDown);
    stage.addEventListener("pointermove", nameMove);
    stage.addEventListener("pointerup", nameUp);
    stage.addEventListener("pointercancel", nameUp);
    stage.addEventListener("wheel", nameWheel, { passive: false });

    const offset = () => camera.position.clone().sub(controls.target);
    handles.current = {
      frame,
      follow,
      remeasure: () => {
        const was = { beside, above, below };
        measure();
        // The camera was fitted to these; they change when it next moves.
        ({ beside, above, below } = was);
        offsetView();
        engine.wake();
      },
      zoom: (factor) => {
        take();
        const o = offset().multiplyScalar(factor);
        o.setLength(THREE.MathUtils.clamp(o.length(), controls.minDistance, controls.maxDistance));
        camera.position.copy(controls.target).add(o);
        engine.wake();
      },
      orbitBy: (azimuth, polar) => {
        const keep = turned || !held;
        take();
        turned = keep;
        const s = new THREE.Spherical().setFromVector3(offset());
        s.theta += azimuth;
        s.phi = THREE.MathUtils.clamp(s.phi + polar, controls.minPolarAngle, controls.maxPolarAngle);
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
        engine.wake();
      },
      drape: (textures) => {
        rasters = textures;
        districts.forEach(dressPiece);
        engine.wake();
      },
      // Drawn positions, not resting ones: an opened province has moved its
      // districts away from where they belong.
      pivot: () => {
        const box = new THREE.Box3();
        const { selected, district } = latest.current;
        for (const p of selected ? districts : provinces)
          if (p.group.visible && (!district || p.id === district)) box.expandByObject(p.group);
        return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
      },
    };

    frame({ ms: 0 });
    setReady(true);

    return () => {
      gone = true;
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", leave);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
      stage.removeEventListener("pointerdown", nameDown);
      stage.removeEventListener("pointermove", nameMove);
      stage.removeEventListener("pointerup", nameUp);
      stage.removeEventListener("pointercancel", nameUp);
      stage.removeEventListener("wheel", nameWheel);
      normals?.dispose();
      engine.dispose();
      core.current = null;
      handles.current = null;
    };
    // Built once on purpose; later changes reach the scene through the store
    // and the refs the frame loop reads.
  }, []);

  const { selected, district, depth, peel, layer } = focus;
  useEffect(() => {
    handles.current?.frame();
  }, [selected, district]);
  useEffect(() => {
    handles.current?.follow();
    core.current?.wake();
  }, [depth, peel]);
  // The source note grows as each layer's survey arrives, and names keep clear of it.
  useEffect(() => {
    handles.current?.remeasure();
  }, [relief, draped]);
  const hidden = useExplorer((s) => s.hidden);
  const isolate = useExplorer((s) => s.isolate);
  useEffect(() => {
    core.current?.castShadows();
    core.current?.wake();
  }, [hidden, layer, isolate]);

  // The soil and water layers wear their measurements the first time a
  // province is opened; they are never seen before that.
  useEffect(() => {
    if (!selected || draped) return;
    let cancelled = false;
    void Promise.all(LAND_LAYERS.map((l) => loadSliceTexture(l.id))).then((textures) => {
      if (cancelled) return;
      handles.current?.drape(textures);
      setDraped(textures.some(Boolean));
    });
    return () => {
      cancelled = true;
    };
  }, [selected, draped]);

  return {
    host,
    labels,
    sliceLabels,
    leaders,
    seas,
    core,
    ready,
    settled,
    dressed,
    relief,
    draped,
    failed,
    hover,
    turning,
    toggleTurning: () => {
      const engine = core.current;
      if (!engine) return;
      engine.controls.autoRotate = !turning;
      engine.controls.autoRotateSpeed = 0.65;
      engine.wake();
      setTurning(!turning);
    },
    zoom: (factor) => handles.current?.zoom(factor),
    orbitBy: (azimuth, polar) => handles.current?.orbitBy(azimuth, polar),
    reframe: () => handles.current?.frame(),
    look: (preset) =>
      handles.current?.frame({
        direction: presetDirection(preset, (host.current?.clientWidth ?? PHONE) < PHONE),
        ms: 700,
      }),
    pivot: () => handles.current?.pivot() ?? null,
  };
}
