/**
 * Pieces of the exploded model: province plates, the four-layer stack of
 * each district, and the dressing that ties pieces to their geographic home.
 * Everything three.js about *what is drawn* lives here; `relief.ts` makes the
 * shapes, `materials.ts` paints them, `core.ts` owns the renderer and the
 * lights, and the explorer component owns behaviour.
 */
import * as THREE from "three";
import { LAND_LAYERS, sliceHeight, stackLevel } from "@/lib/exploded-map";
import type { Dem } from "@/lib/dem";
import { SCENE, SLABS } from "@/design/ramps";
import type { ProvinceCode } from "@/lib/types";
import { capMaterial, footMaterial, wallMaterial } from "./materials";
import {
  BASE_THICKNESS,
  footShade,
  landHeight,
  makeSlab,
  outlineSurface,
  raiseSlab,
  type Slab,
  type SlabOptions,
} from "./relief";

export interface Piece {
  id: string;
  province: ProvinceCode;
  group: THREE.Group;
  /** One surface per layer, in LAND_LAYERS order; a province has just the land. */
  meshes: THREE.Mesh[];
  centre: THREE.Vector3;
  size: THREE.Vector3;
  anchor: THREE.Vector3;
  /** World centre before re-centring, needed to map vertices back to lon/lat. */
  origin: THREE.Vector3;
  /** Height of the land at the middle of the piece, for its name to stand on. */
  crown: number;
  slabs: { slab: Slab; options: SlabOptions }[];
  /** The shade where it meets the table. See `seat`. */
  foot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** The outermost points of its surface, for framing. See `reachOf`. */
  reach?: THREE.Vector3[];
}

/** How long an edge may be before it is split, in scene units (1 ≈ 16 km). */
const PROVINCE_EDGE = 0.5;
const DISTRICT_EDGE = 0.36;
/** How thick a lifted layer is. The base layer runs down to the floor. */
const SHEET_THICKNESS = 0.36;
/**
 * The measured layers follow the land only this far. They are printed plates,
 * not ground: with its mountains on every one, a stack is four copies of the
 * same lump, and each hill's shade changes the colour that is the measurement.
 */
export const PLATE_RELIEF = 0.22;

/** A province is as tall as its districts' closed stacks, so opening it does not jump. */
export const PLATE_RISE = BASE_THICKNESS + sliceHeight(LAND_LAYERS.length - 1, 0);

export function makePiece(
  id: string,
  province: ProvinceCode,
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon,
  stack: boolean,
): Piece {
  const surface = outlineSurface(geometry, stack ? DISTRICT_EDGE : PROVINCE_EDGE);
  const box = new THREE.Box2();
  for (let i = 0; i < surface.points.length; i += 2)
    box.expandByPoint(new THREE.Vector2(surface.points[i], surface.points[i + 1]));
  const middle = box.getCenter(new THREE.Vector2());
  const extent = box.getSize(new THREE.Vector2());
  const centre = new THREE.Vector3(middle.x, 0, middle.y);
  const group = new THREE.Group();
  group.position.copy(centre);

  const plate: SlabOptions = { origin: centre, rise: PLATE_RISE, sheet: null };
  const base: SlabOptions = { origin: centre, rise: BASE_THICKNESS, sheet: null };
  // Each layer lies in the one below when the stack is closed. The land is the
  // only one with mountains, and is as thick as they are high.
  const sheet = { origin: centre, rise: BASE_THICKNESS, sheet: SHEET_THICKNESS, under: PLATE_RELIEF };
  const slabs = (
    stack
      ? [{ ...base, relief: PLATE_RELIEF }, { ...sheet, relief: PLATE_RELIEF }, sheet]
      : [plate]
  ).map((options: SlabOptions) => ({
    slab: makeSlab(surface, options),
    options,
  }));

  const meshes = (stack ? LAND_LAYERS : [LAND_LAYERS[0]]).map((layer, i) => {
    const level = stackLevel(i);
    const { slab } = slabs[!stack || level === 0 ? 0 : i === 0 ? 2 : 1];
    const userData = { id, province, layer: layer.id };
    const cap = new THREE.Mesh(slab.cap, capMaterial(stack ? SLABS[layer.id] : SCENE.modelBase));
    const wall = new THREE.Mesh(slab.wall, wallMaterial(stack ? SLABS[layer.id] : SCENE.earth));
    cap.castShadow = cap.receiveShadow = true;
    wall.castShadow = wall.receiveShadow = true;
    cap.position.y = stack ? sliceHeight(level, 0) : 0;
    cap.userData = userData;
    wall.userData = userData;
    cap.add(wall);
    if (layer.id === "land") {
      const rim = new THREE.LineSegments(
        slab.rim,
        new THREE.LineBasicMaterial({ color: SCENE.border, transparent: true, opacity: 0.55 }),
      );
      cap.add(rim);
    }
    group.add(cap);
    return cap;
  });
  const foot = new THREE.Mesh(footShade(slabs[0].slab), footMaterial());
  foot.renderOrder = 1;
  group.add(foot);
  return {
    id,
    province,
    group,
    meshes,
    centre,
    size: new THREE.Vector3(extent.x, PLATE_RISE, extent.y),
    anchor: centre.clone(),
    origin: centre.clone(),
    crown: PLATE_RISE,
    slabs,
    foot,
  };
}

/** How dark the shade at a foot is, and how far up a piece must go to lose it. */
const FOOT_SHADE = 0.42;
const FOOT_LOST = 3;

/**
 * Keeps a piece's foot shade on the table wherever the piece has gone. Land
 * that is lifted, or lying flat, has none.
 */
export function seat({ group, foot }: Piece): void {
  const { y } = group.position;
  foot.position.y = (0.012 - y) / group.scale.y;
  foot.material.opacity = FOOT_SHADE * Math.max(0, 1 - y / FOOT_LOST) ** 2 * group.scale.y;
}

/** The middle of a layer's cut edge at one of the piece's outermost points. */
export function edgeAt(piece: Piece, layer: number, reach: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const land = reach.y - BASE_THICKNESS;
  const height =
    layer === 0
      ? BASE_THICKNESS + (land * (1 + PLATE_RELIEF) - SHEET_THICKNESS) / 2
      : layer === LAND_LAYERS.length - 1
        ? (BASE_THICKNESS + PLATE_RELIEF * land) / 2
        : BASE_THICKNESS + PLATE_RELIEF * land - SHEET_THICKNESS / 2;
  return out
    .set(reach.x, height + piece.meshes[layer].position.y, reach.z)
    .multiply(piece.group.scale)
    .add(piece.group.position);
}

/** The wall under a layer's surface. */
export function wallOf(mesh: THREE.Mesh): THREE.Mesh {
  return mesh.children[0] as THREE.Mesh;
}

/**
 * Lifts a piece onto the real land surface. Pieces draw flat until the grid
 * resolves; a failed fetch simply leaves them as they were.
 */
export function raisePiece(piece: Piece, dem: Dem): void {
  for (const { slab, options } of piece.slabs) raiseSlab(slab, dem, options);
  piece.crown = PLATE_RISE + landHeight(dem, piece.origin.x, piece.origin.z);
  piece.reach = undefined;
}

const BEARINGS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * 2 * Math.PI;
  return [Math.cos(angle), Math.sin(angle)] as const;
});

/**
 * The points a piece's surface goes out to on every side, and its summit,
 * measured from its middle. A frame drawn round these fits the land itself;
 * one drawn round its box leaves room for corners with nothing in them.
 */
export function reachOf(piece: Piece): THREE.Vector3[] {
  if (piece.reach) return piece.reach;
  const at = piece.meshes[0].geometry.getAttribute("position");
  const furthest = [...BEARINGS, null].map((bearing) => {
    let best = 0;
    let most = -Infinity;
    for (let i = 0; i < at.count; i++) {
      const out = bearing ? at.getX(i) * bearing[0] + at.getZ(i) * bearing[1] : at.getY(i);
      if (out > most) [best, most] = [i, out];
    }
    return new THREE.Vector3().fromBufferAttribute(at, best);
  });
  return (piece.reach = furthest);
}

/** The faint outline that marks where the selected province sits in the country. */
export function buildFootprints(
  provinces: Piece[],
): { id: string; outline: THREE.LineSegments }[] {
  return provinces.map((piece) => {
    const flat = piece.slabs[0].slab.rim.clone();
    const position = flat.getAttribute("position");
    for (let i = 0; i < position.count; i++) position.setY(i, 0.03);
    const outline = new THREE.LineSegments(
      flat,
      new THREE.LineBasicMaterial({
        color: SCENE.footprint,
        transparent: true,
        opacity: 0.45,
      }),
    );
    outline.position.copy(piece.centre);
    return { id: piece.id, outline };
  });
}

/** Disposes every geometry and material under a root, once each. */
export function disposeSubtree(root: THREE.Object3D): void {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometry.add(mesh.geometry);
    if (mesh.material)
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(
        (material) => materials.add(material),
      );
  });
  geometry.forEach((entry) => entry.dispose());
  materials.forEach((entry) => entry.dispose());
}
