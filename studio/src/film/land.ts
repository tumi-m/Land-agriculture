/**
 * The land itself: the app's own relief model, built by the app's own code
 * (src/scene) from the same grids, so the film shows what the reader will
 * find. Built once in each browser tab that renders.
 */
import * as THREE from "three";
import { staticFile } from "remotion";
import { DISTRICTS_BY_PROVINCE, ESWATINI, LESOTHO, MAP_HEIGHT, MAP_WIDTH, PROVINCE_NAMES_AT, PROVINCE_SHAPES, project } from "@/lib/geo";
import { LAND_LAYERS, explosionOffset, stackLevel } from "@/lib/exploded-map";
import { loadDem } from "@/lib/dem";
import { SCENE, SLABS, STAGE } from "@/design/ramps";
import { dress, normalTexture, setVeilColour, veilOf } from "@/scene/materials";
import { PLATE_RELIEF, PLATE_RISE, makePiece, raisePiece, seat, wallOf, type Piece } from "@/scene/pieces";
import { BASE_THICKNESS, landHeight, softened } from "@/scene/relief";
import { softenShadows } from "@/scene/shadows";
import { GROUND_GRID, loadGround, loadSkin, loadSliceTexture, sceneBounds } from "@/scene/textures";
import { FEATURED, FEATURED_LAYERS, NOTICE_PINS } from "./data";
import type { Opening } from "./shot";

export const PROVINCES = Object.fromEntries(PROVINCE_SHAPES.map((p) => [p.code, p.name]));

/** The names on the water and next door, by longitude and latitude. */
const SEA = [
  { name: "Atlantic Ocean", at: [13.6, -31.2] },
  { name: "Indian Ocean", at: [32.6, -33.2] },
  { name: "Lesotho", at: [28.25, -29.6] },
  { name: "Eswatini", at: [31.45, -26.55] },
] as const satisfies { name: string; at: [number, number] }[];

export interface Land {
  provinces: Piece[];
  /** Lesotho and Eswatini: there to be seen, not to be opened. */
  next: Piece[];
  districts: Piece[];
  /** What every district border on the provinces is drawn with. */
  lines: THREE.LineBasicMaterial;
  featured: Piece;
  chart: { map: THREE.Texture; width: number; depth: number; x: number; z: number };
  /** Where each province's name stands, at rest. */
  names: { code: string; name: string; at: THREE.Vector3 }[];
  sea: { name: string; at: THREE.Vector3 }[];
  /** The ground under each pin, in NOTICE_PINS order. */
  pins: THREE.Vector3[];
  /** Where the featured district's own pin stands on its lowest layer, from the piece's middle. */
  register: THREE.Vector3;
}

let land: Promise<Land> | null = null;
export const loadLand = () => (land ??= build());

async function build(): Promise<Land> {
  // The studio serves a copy of the app's grids under its own static root.
  const base = staticFile("data").replace(/\/data$/, "");
  const [grid, skin, ground, ...rasters] = await Promise.all([
    loadDem(base),
    loadSkin(base),
    loadGround("light", base),
    ...LAND_LAYERS.map((l) => loadSliceTexture(l.id, base)),
  ]);
  if (!grid || !skin || !ground) throw new Error("The land's grids did not load: run `npm run design`");

  softenShadows();
  setVeilColour(STAGE.light.veil);
  const dem = softened(grid);
  const normals = normalTexture(dem);
  skin.anisotropy = 16;
  ground.anisotropy = 16;

  const provinces = PROVINCE_SHAPES.map((p) => makePiece(p.code, p.code, p.geometry, false));
  const next = [makePiece("lesotho", "FS", LESOTHO, false), makePiece("eswatini", "MP", ESWATINI, false)];
  // Every other district is only drawn as a border on its province.
  const borders = Object.entries(DISTRICTS_BY_PROVINCE)
    .filter(([code]) => code !== FEATURED.province)
    .flatMap(([code, shapes]) => shapes.map((d) => makePiece(d.id, code as Piece["province"], d.geometry, false)));
  const districts = DISTRICTS_BY_PROVINCE[FEATURED.province].map((d) =>
    makePiece(d.id, FEATURED.province, d.geometry, true),
  );
  const box = new THREE.Box3();
  for (const p of provinces) box.expandByObject(p.group);
  const middle = box.getCenter(new THREE.Vector3()).setY(0);
  for (const piece of [...provinces, ...next, ...districts]) {
    raisePiece(piece, dem);
    piece.meshes.forEach((mesh, i) => dress(mesh, { map: i === 0 ? skin : rasters[i], normals: i === 0 ? normals : null }));
    piece.centre.sub(middle);
    piece.group.position.copy(piece.centre);
  }
  for (const { meshes } of next) (meshes[0].material as THREE.MeshLambertMaterial).color.set(SCENE.abroad);
  const lines = new THREE.LineBasicMaterial({ color: SCENE.border, transparent: true, opacity: 0 });
  // The home province's borders are its districts' own, until they are its pieces.
  const ruled = [...borders, ...DISTRICTS_BY_PROVINCE[FEATURED.province].map((d) => makePiece(d.id, FEATURED.province, d.geometry, false))];
  for (const d of ruled) {
    raisePiece(d, dem);
    const line = new THREE.LineSegments((d.meshes[0].children[1] as THREE.LineSegments).geometry, lines);
    const home = provinces.find((p) => p.id === d.province)!;
    line.position.copy(d.centre).sub(middle).sub(home.centre);
    home.group.add(line);
  }

  const onMap = ([x, y]: [number, number]) => new THREE.Vector3((x - MAP_WIDTH / 2) / 10, 0, (y - MAP_HEIGHT / 2) / 10);
  const onLand = (world: THREE.Vector3) =>
    world.setY(PLATE_RISE + landHeight(dem, world.x, world.z)).sub(middle);
  const edges = sceneBounds(GROUND_GRID);
  const pins = NOTICE_PINS.map((p) => onLand(onMap(p.at)));
  const featured = districts.find((d) => d.id === FEATURED.id)!;
  const own = NOTICE_PINS.findIndex((p) => p.district === FEATURED_LAYERS.name);
  // Towards the camera from the middle, where the layers above leave it in view.
  const register = pins[own].clone().sub(featured.centre).add(new THREE.Vector3(0.6, 0, 4.2));
  const under = register.clone().add(featured.origin);
  register.setY(BASE_THICKNESS + PLATE_RELIEF * landHeight(dem, under.x, under.z));
  return {
    provinces,
    next,
    districts,
    lines,
    featured,
    chart: {
      map: ground,
      width: edges.xEast - edges.xWest,
      depth: edges.zSouth - edges.zNorth,
      x: (edges.xWest + edges.xEast) / 2 - middle.x,
      z: (edges.zNorth + edges.zSouth) / 2 - middle.z,
    },
    names: Object.entries(PROVINCE_NAMES_AT).map(([code, at]) => ({
      code,
      name: PROVINCES[code],
      at: onLand(onMap(project(at))),
    })),
    sea: SEA.map(({ name, at }) => ({ name, at: onMap(project([...at])).sub(middle) })),
    pins,
    register,
  };
}

/**
 * Straight out from the middle, neighbours at the same bearing stay stuck
 * together. A nudge each, in scene units east and south, so every gap shows.
 */
const NUDGE: Record<string, [number, number]> = {
  WC: [-1, 4], EC: [0, 2], NC: [-3, -4], FS: [-3, 2], KZN: [5, 5], NW: [-3, 0], GP: [-1.5, 0.5], MP: [3, -3], LP: [1, -6],
};
/** How far a piece has moved from home when the provinces are apart. */
export function partedBy(piece: Piece, amount: number): [number, number] {
  const [x, z] = explosionOffset([piece.centre.x, piece.centre.z], [0, 0], amount, PARTING);
  const [east, south] = NUDGE[piece.id] ?? [0, 0];
  return [x + east * amount, z + south * amount];
}

/** Land round an open province lies almost flat. */
const LYING_DOWN = 0.1;
/** How far quiet land fades into the chart. */
const QUIET = 1;
/** And the countries next door, before anything has opened. */
const ABROAD = 0.78;
/** The furthest a province moves when the country opens, in scene units. */
const PARTING = 14;
const DISTRICT_PARTING = 7;
const DISTRICT_LIFT = 2.4;
const FEATURED_LIFT = 1.6;
const LAYER_GAP = 2.7;

/** Height of a layer above its piece's own floor, land first. */
export const layerHeight = (gaps: number[], layer: number) =>
  stackLevel(layer) * 0.5 +
  // The lowest gap is wider: a pin stands in it.
  gaps.reduce((sum, g, i) => sum + (i < layer ? 0 : g * (i === 2 ? 1.45 : 1)), 0) * LAYER_GAP;

const LAYER_EDGE = new THREE.Color();
/** The line drawn round a piece's land. */
const rimOf = (piece: Piece) =>
  (piece.meshes[0].children[1] as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>).material;

/** Where the land's pieces stand at a given opening. */
export function arrange({ provinces, next, districts, featured, lines }: Land, open: Opening): void {
  const isOpen = open.districts > 0 || open.quiet > 0;
  const home = provinces.find((p) => p.id === FEATURED.province)!;
  lines.opacity = 0.85 * open.lines * (1 - 0.8 * open.quiet);
  for (const p of [...provinces, ...next]) {
    const abroad = next.includes(p);
    // The countries next door stay where they are, as part of the chart.
    const [x, z] = abroad ? [0, 0] : partedBy(p, open.provinces);
    p.group.position.set(p.centre.x + x, 0, p.centre.z + z);
    if (p === home) {
      // Its districts stand exactly where it stood, so the swap is unseen.
      p.group.visible = !isOpen;
      seat(p);
      continue;
    }
    p.group.scale.y = 1 - (1 - LYING_DOWN) * Math.max(open.quiet, abroad ? open.provinces : 0);
    seat(p);
    const pale = abroad ? ABROAD + (1 - ABROAD) * open.provinces : 0;
    const veil = pale + (QUIET - pale) * open.quiet;
    for (const mesh of [p.meshes[0], wallOf(p.meshes[0])]) veilOf(mesh).value = veil;
    // Its borders go quiet with it, so words can be read over them.
    rimOf(p).opacity = 0.55 * (1 - 0.6 * open.quiet) * (abroad ? 1 - 0.8 * open.provinces : 1);
  }
  const [hx, hz] = partedBy(home, open.provinces);
  for (const d of districts) {
    const [x, z] = explosionOffset(
      [d.centre.x, d.centre.z],
      [home.centre.x, home.centre.z],
      open.districts,
      DISTRICT_PARTING,
    );
    const chosen = d === featured;
    d.group.visible = isOpen;
    d.group.position.set(
      d.centre.x + hx + x,
      chosen ? FEATURED_LIFT * open.lift : 0,
      d.centre.z + hz + z,
    );
    // The rest of the province lies down too, so the open stack stands alone.
    if (!chosen) d.group.scale.y = 1 - (1 - LYING_DOWN) * open.lift;
    seat(d);
    d.meshes.forEach((mesh, i) => {
      mesh.position.y = layerHeight(chosen ? open.gaps : [0, 0, 0], i);
      const veil = chosen ? 0 : QUIET * open.lift;
      for (const m of [mesh, wallOf(mesh)]) veilOf(m).value = veil;
      // Its cut edge is the province's own earth until the layers show.
      (wallOf(mesh).material as THREE.MeshLambertMaterial).color
        .set(SCENE.earth)
        .lerp(LAYER_EDGE.set(SLABS[LAND_LAYERS[i].id]), open.districts);
    });
    // District borders draw in as the province opens, not all at once.
    rimOf(d).opacity = Math.max(0.55 * open.quiet, 0.85 * open.lines) * (d === featured ? 1 : 1 - 0.9 * open.lift);
  }
}
