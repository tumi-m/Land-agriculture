"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { loadDem } from "@/lib/dem";
import { DISTRICTS_BY_PROVINCE, LESOTHO, MAP_HEIGHT, MAP_WIDTH, PROVINCE_LABELS, PROVINCE_SHAPES } from "@/lib/geo";
import { LAND_LAYERS, sliceHeight, spacedLabels, stackLevel, type LandLayer } from "@/lib/exploded-map";
import type { ProvinceCode } from "@/lib/types";
import { isolatedDistrict, useExplorer } from "@/state/explorer";
import {
  DEFAULT_PRESET,
  fitView,
  presetDirection,
  presetFor,
  type CameraPresetId,
} from "@/scene/camera";
import { createSceneCore, type SceneCore } from "@/scene/core";
import { dress, normalTexture, veilOf } from "@/scene/materials";
import { pieceTransforms, stageDepth } from "@/scene/depth";
import { loadSkin, loadSliceTexture } from "@/scene/textures";
import { buildFootprints, makePiece, raisePiece, wallOf, type Piece } from "@/scene/pieces";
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
const SUNRISE_MS = 2200;
/** Land outside the choice lies down flat on the table; the choice stands up. */
const RESTING_HEIGHT = 0.1;
const NEIGHBOUR_HEIGHT = 0.4;
/** Empty stage kept around whatever is framed, in px. */
const FRAME_MARGIN = 28;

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

/**
 * How much of the stage the chrome covers on each side. A bar, dock or panel
 * says which edge it holds with data-edge; its resting box is read from
 * layout, not from the screen, so a panel still sliding in counts in full.
 */
export function chromeInsets(stage: HTMLElement): Insets {
  const box = (el: HTMLElement) => {
    let left = 0;
    let top = 0;
    for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
      left += e.offsetLeft;
      top += e.offsetTop;
    }
    return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
  };
  const frame = box(stage);
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const el of document.querySelectorAll<HTMLElement>("[data-edge]")) {
    if (!el.offsetWidth || !el.offsetHeight) continue;
    const b = box(el);
    const edge = el.dataset.edge as keyof Insets;
    const covered = {
      top: b.bottom - frame.top,
      left: b.right - frame.left,
      right: frame.right - b.left,
      bottom: frame.bottom - b.top,
    }[edge];
    insets[edge] = Math.max(insets[edge], covered);
  }
  return insets;
}

export interface ModelScene {
  host: RefObject<HTMLDivElement | null>;
  labels: RefObject<Map<string, HTMLButtonElement>>;
  sliceLabels: RefObject<Map<string, HTMLButtonElement>>;
  leaders: RefObject<Map<string, SVGLineElement>>;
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
    const width = country.max.x - country.min.x;
    const districts: Piece[] = [];
    const opened = new Set<string>();
    let dem: Awaited<ReturnType<typeof loadDem>> = null;
    let normals: THREE.Texture | null = null;
    let skin: THREE.Texture | null = null;
    let rasters: (THREE.Texture | null)[] = [];

    const dressPiece = (piece: Piece) =>
      piece.meshes.forEach((mesh, i) =>
        dress(mesh, { map: i === 0 ? skin : rasters[i], normals }),
      );
    const place = (piece: Piece) => {
      piece.centre.sub(centre);
      piece.group.position.copy(piece.centre);
      piece.anchor.copy(piece.centre);
      scene.add(piece.group);
    };
    // Land next door: there to be seen, not to be chosen.
    const lesotho = makePiece("lesotho", "FS", LESOTHO, false);
    veilOf(lesotho.meshes[0]).value = veilOf(wallOf(lesotho.meshes[0])).value = 0.86;
    [...provinces, lesotho].forEach(place);
    const footprints = buildFootprints(provinces);
    for (const { outline } of footprints) scene.add(outline);
    // Names stand where a cartographer would put them, not at the middle of
    // a bounding box that may lie over the next province.
    const nameAt = new Map(
      PROVINCE_LABELS.map((l) => [
        l.code as string,
        new THREE.Vector3((l.x - MAP_WIDTH / 2) / 10, 0, (l.y - MAP_HEIGHT / 2) / 10).sub(centre),
      ]),
    );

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
      dem = grid;
      skin = surface;
      if (grid) {
        for (const piece of [...provinces, lesotho, ...districts]) raisePiece(piece, grid);
        normals = normalTexture(grid);
      }
      for (const piece of [...provinces, lesotho, ...districts]) dressPiece(piece);
      setRelief(grid ? "ready" : "failed");
      setDressed(true);
      engine.castShadows();
      frame({ ms: 0 });
    });

    // ── Where everything goes ───────────────────────────────────────────
    /** The pure function's inputs, read by both the framing and the frame
     *  loop, so what is drawn and what is aimed at cannot disagree. */
    const depthInput = () => ({
      depth: stageDepth(latest.current.depth, useExplorer.getState().selection),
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
    let opening = false;
    /** The reader has moved the camera; leave it where they put it. */
    let held = false;
    let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

    const measure = () => {
      insets = chromeInsets(el);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 1 || h < 1) return;
      camera.setViewOffset(
        w,
        h,
        (insets.right - insets.left) / 2,
        (insets.bottom - insets.top) / 2,
        w,
        h,
      );
      camera.updateProjectionMatrix();
    };

    /** The corners of whatever the choice puts on the table. */
    const subject = (): THREE.Vector3[] => {
      const { selected, district, peel } = latest.current;
      open(selected);
      const transforms = pieceTransforms(depthInput());
      const child = districts.find((p) => p.id === district && p.province === selected);
      const pieces = child
        ? [child]
        : selected
          ? districts.filter((p) => p.province === selected)
          : provinces;
      return pieces.flatMap((p) => {
        const t = transforms.get(p.id);
        const top =
          p.crown + (child ? sliceHeight(3, peel) + chosenLift(peel) : (t?.lift ?? 0));
        const foot = child ? chosenLift(peel) : 0;
        const x = p.centre.x + (t?.offsetX ?? 0);
        const z = p.centre.z + (t?.offsetZ ?? 0);
        return [-0.5, 0.5].flatMap((sx) =>
          [-0.5, 0.5].flatMap((sz) =>
            [foot, top].map((y) => new THREE.Vector3(x + sx * p.size.x, y, z + sz * p.size.z)),
          ),
        );
      });
    };

    const frame: Handles["frame"] = ({ direction, ms = FLIGHT_MS } = {}) => {
      measure();
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 1 || h < 1) return;
      const looking = direction ?? presetDirection(DEFAULT_PRESET);
      // The chosen district's names stand to its left; leave them room.
      const names = latest.current.district ? 190 : 0;
      const { target, distance } = fitView(subject(), looking, camera.fov, w / h, {
        width: (w - insets.left - insets.right - 2 * FRAME_MARGIN - names) / w,
        height: (h - insets.top - insets.bottom - 2 * FRAME_MARGIN) / h,
      });
      const to = target.clone().addScaledVector(looking, distance);
      held = false;
      // The opening shot lands wherever the frame now is.
      if (opening && flight) {
        flight.to = to;
        flight.targetTo = target;
        engine.wake();
        return;
      }
      flight = {
        from: camera.position.clone(),
        to,
        targetFrom: controls.target.clone(),
        targetTo: target,
        time: performance.now(),
        ms,
      };
      engine.wake();
    };
    /** Keeps the subject in frame while a slider moves it, at the angle the
     *  reader has chosen, unless they have taken the camera. */
    const follow = () => {
      if (held || opening) return;
      frame({
        direction: (flight ? flight.to.clone().sub(flight.targetTo) : camera.position.clone().sub(controls.target)).normalize(),
        ms: FOLLOW_MS,
      });
    };
    const take = () => {
      flight = null;
      opening = false;
      held = true;
    };

    // ── The opening: provinces settle west to east as the sun comes up ──
    const began = performance.now();
    const drop = reduced ? 0 : width * 0.1;
    const order = new Map(
      [...provinces].sort((a, b) => a.centre.x - b.centre.x).map((p, i) => [p.id, i]),
    );
    const entrance = (id: string, now: number) => {
      if (!drop) return 0;
      const t = (now - began - (order.get(id) ?? 0) * 85) / 820;
      return drop * (1 - easeOut(Math.min(1, Math.max(0, t))));
    };
    for (const p of provinces) p.group.position.y = entrance(p.id, began);
    const sunTo = engine.sun.position.clone();
    const sunFrom = new THREE.Vector3(-180, 26, -40);
    if (drop) engine.sun.position.copy(sunFrom);
    /** Moves the sun; false once it is up. */
    const sunrise = (now: number) => {
      if (!drop || engine.sun.position.equals(sunTo)) return false;
      const t = Math.min(1, (now - began) / SUNRISE_MS);
      engine.sun.position.lerpVectors(sunFrom, sunTo, easeOut(t));
      if (t === 1) engine.sun.position.copy(sunTo);
      return true;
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
    }[] = [];
    const queueLabel = (id: string, point: THREE.Vector3, visible: boolean, rank = 0) => {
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
      pending.push({ node, id, x: s.x, y: s.y, visible: visible && !s.behind && inside, rank });
    };
    // Measured only while drawn in full. Measuring a dot would say it fits,
    // turn it back into a name, collide, and flicker between the two.
    const labelSizes = new Map<string, { width: number; height: number }>();
    const applyLabels = () => {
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
      const { shown } = placeLabels(
        pending
          .filter((entry) => entry.visible)
          .map((entry) => {
            const { width: w, height: h } = labelSizes.get(entry.id) ?? { width: 110, height: 24 };
            // Clamped before the collision test: a name pulled in from the
            // edge can land on its neighbour.
            const p = clampLabelPoint(
              entry.x - insets.left,
              entry.y - insets.top,
              w,
              h,
              free.width,
              free.height,
            );
            entry.x = p.x + insets.left;
            entry.y = p.y + insets.top;
            return { id: entry.id, x: entry.x, y: entry.y, width: w, height: h, rank: entry.rank };
          }),
        labelCap(el.clientWidth),
      );
      const drawn = new Set(shown);
      for (const entry of pending) {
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
        const at = piece.group.position.clone();
        // Where the layer's own left edge is on screen, whichever way the
        // model has been turned.
        let edge = { x: Infinity, y: 0 };
        for (const [sx, sz] of [[-0.42, 0], [0.42, 0], [0, -0.42], [0, 0.42]]) {
          const s = projectToScreen(
            new THREE.Vector3(
              at.x + sx * piece.size.x,
              at.y + mesh.position.y + (piece.crown - 1.4),
              at.z + sz * piece.size.z,
            ),
            camera,
            w,
            h,
          );
          if (s.x < edge.x) edge = s;
        }
        return { id: layer.id, visible: mesh.visible, ...edge };
      });
      const gap = 48;
      const ys = spacedLabels(
        entries.map((e) => e.y - gap / 2),
        insets.top + 12,
        h - insets.bottom - gap - 8,
        gap,
      );
      entries.forEach((entry, i) => {
        const node = sliceLabels.current.get(entry.id);
        const line = leaders.current.get(entry.id);
        if (!node || !line) return;
        const right = Math.max(insets.left + node.offsetWidth + 12, entry.x - 30);
        node.style.transform = `translate(${right - node.offsetWidth}px,${ys[i]}px)`;
        node.style.opacity = entry.visible ? "1" : "0";
        node.style.pointerEvents = entry.visible ? "auto" : "none";
        node.tabIndex = entry.visible ? 0 : -1;
        line.style.opacity = entry.visible ? "1" : "0";
        line.setAttribute("x1", String(right));
        line.setAttribute("y1", String(ys[i] + gap / 2 - 2));
        line.setAttribute("x2", String(entry.x + 6));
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
      const transforms = pieceTransforms(depthInput());
      let moved = sunrise(now) || now - began < SUNRISE_MS;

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
        p.group.position.y = entrance(p.id, now) + liftFor(p.id, hovered, speed);
        const [scale, scaling] = toward(p.group.scale.y, state.selected ? RESTING_HEIGHT : 1, speed);
        p.group.scale.y = scale;
        if (scaling || before.distanceToSquared(p.group.position) > 1e-6) moved = true;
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
        );
      }
      const [rest, resting] = toward(lesotho.group.scale.y, state.selected ? RESTING_HEIGHT : 1, speed);
      lesotho.group.scale.y = rest;
      lesotho.group.visible = !solo;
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
        p.meshes.forEach((mesh, i) => {
          const layer = LAND_LAYERS[i];
          const visible = !chosen || !store.hidden.has(layer.id);
          if (mesh.visible !== visible) moved = true;
          mesh.visible = visible;
          const level = stackLevel(i);
          const want = sliceHeight(level, chosen ? state.peel : (t?.layerGap ?? 0));
          // The floor layer first, each one a beat after the one below it.
          if (!chosen || reduced || now - peelAt >= level * PEEL_STEP_MS) {
            const [y, sliding] = toward(mesh.position.y, want, speed);
            mesh.position.y = y;
            if (sliding) moved = true;
          } else engine.wake();
          setVeil(mesh, quiet ? 1 : 0, speed);
          const read = chosen && state.layer === layer.id;
          const pointed = hovering?.id === p.id && (!chosen || hovering.layer === layer.id);
          glow(mesh, layer.colour, read ? 0.16 : pointed ? 0.1 : 0);
          glow(wallOf(mesh), layer.colour, read ? 0.45 : pointed ? 0.2 : 0);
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

      if (flight) {
        const t = reduced || flight.ms === 0 ? 1 : Math.min(1, (now - flight.time) / flight.ms);
        const e = easeOut(t);
        camera.position.lerpVectors(flight.from, flight.to, e);
        controls.target.lerpVectors(flight.targetFrom, flight.targetTo, e);
        if (t === 1) {
          flight = null;
          opening = false;
        }
      }
      camera.updateMatrixWorld();
      nameLayers(chosenPiece);
      applyLabels();
      if (moved) {
        engine.castShadows();
        engine.wake();
      }
      // Whether the opening shot landed, was cancelled by a drag, or never
      // ran, the first frame without a flight settles it.
      if (!flight && !openingDone) {
        openingDone = true;
        setSettled(true);
      }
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
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY };
      controls.autoRotate = false;
      setTurning(false);
    };
    const move = (e: PointerEvent) => {
      engine.wake();
      if (start && !isTap(start, { x: e.clientX, y: e.clientY })) take();
      if (e.pointerType === "touch") return;
      const data = hitAt(e.clientX, e.clientY)?.object.userData;
      hovering = data ? { id: data.id, layer: data.layer } : null;
      el.style.cursor = hovering ? "pointer" : "grab";
      setHover(hovering?.id ?? "");
    };
    const up = (e: PointerEvent) => {
      const tapped = isTap(start, { x: e.clientX, y: e.clientY });
      start = null;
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
        store.setPeel(0.82);
        // A tap on closed ground is a tap on the place, not on the layer
        // that happens to be on top; keep whichever one is being read.
        const layer = latest.current.layer;
        if (layer === "opportunity") store.selectDistrict(data.province, data.id);
        else store.selectLayer(data.province, data.id, layer);
      } else if (data.layer === "opportunity") store.selectDistrict(data.province, data.id);
      else store.selectLayer(data.province, data.id, data.layer);
      picked.current();
    };
    const leave = () => {
      engine.wake();
      start = null;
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

    const offset = () => camera.position.clone().sub(controls.target);
    handles.current = {
      frame,
      follow,
      zoom: (factor) => {
        take();
        const o = offset().multiplyScalar(factor);
        o.setLength(THREE.MathUtils.clamp(o.length(), controls.minDistance, controls.maxDistance));
        camera.position.copy(controls.target).add(o);
        engine.wake();
      },
      orbitBy: (azimuth, polar) => {
        take();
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

    frame({ ms: SUNRISE_MS });
    // The opening shot glides in from high over the west and lands on the
    // framed view. Any drag, zoom or button takes over from it.
    if (flight && drop) {
      const shot = flight as { from: THREE.Vector3; to: THREE.Vector3; targetFrom: THREE.Vector3; targetTo: THREE.Vector3 };
      const away = shot.to
        .clone()
        .sub(shot.targetTo)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.5)
        .multiplyScalar(1.35);
      away.y *= 1.25;
      shot.from = shot.targetTo.clone().add(away);
      shot.targetFrom = shot.targetTo.clone();
      camera.position.copy(shot.from);
      controls.target.copy(shot.targetTo);
      opening = true;
    }
    setReady(true);

    return () => {
      gone = true;
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", leave);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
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
    look: (preset) => handles.current?.frame({ direction: presetDirection(preset), ms: 700 }),
    pivot: () => handles.current?.pivot() ?? null,
  };
}
