/**
 * The baked rasters draped on the model: the land-cover skin on every
 * surface you would stand on, soil pH on the soil layer, rainfall on the
 * water layer.
 *
 * The rasters are plain longitude/latitude grids; the model is drawn in
 * Mercator. Mercator is separable — x follows longitude linearly, y follows
 * latitude but not linearly — and a slice's top face is a few large
 * triangles with no vertices inside, across which texture coordinates are
 * interpolated linearly. Texture coordinates taken straight from latitude
 * would drift by tens of kilometres across South Africa's 13° of latitude.
 * So each raster's rows are resampled once into Mercator spacing, after
 * which a coordinate that is linear in scene space is exact.
 *
 * The geometry here is pure and tested (tests/uv.test.ts); loading and
 * resampling the images needs a browser.
 */
import * as THREE from "three";
import { SCENE } from "@/design/ramps";
import { MAP_HEIGHT, MAP_WIDTH, projection } from "@/lib/geo";
import type { LandLayer } from "@/lib/exploded-map";

export interface RasterGrid {
  west: number;
  east: number;
  south: number;
  north: number;
}

/** Every baked layer shares this grid (public/data/layers/*.json). */
export const LAYER_GRID: RasterGrid = {
  west: 16.35,
  east: 33.05,
  south: -35,
  north: -22,
};

export interface SceneBounds {
  xWest: number;
  xEast: number;
  zNorth: number;
  zSouth: number;
}

/** Projected pixels to scene units: the inverse of worldToLonLat. */
function toScene([x, y]: [number, number]): [number, number] {
  return [(x - MAP_WIDTH / 2) / 10, (y - MAP_HEIGHT / 2) / 10];
}

/** The scene rectangle a raster grid covers; north is the smaller z. */
export function sceneBounds(grid: RasterGrid = LAYER_GRID): SceneBounds {
  const [xWest, zNorth] = toScene(
    projection([grid.west, grid.north]) as [number, number],
  );
  const [xEast, zSouth] = toScene(
    projection([grid.east, grid.south]) as [number, number],
  );
  return { xWest, xEast, zNorth, zSouth };
}

/**
 * Texture coordinates for a scene point, for a texture whose rows have been
 * resampled into Mercator spacing. u runs west to east; v runs south to
 * north, as three.js reads a texture with its first row at the top.
 */
export function sceneUv(
  x: number,
  z: number,
  bounds: SceneBounds,
): [number, number] {
  return [
    (x - bounds.xWest) / (bounds.xEast - bounds.xWest),
    1 - (z - bounds.zNorth) / (bounds.zSouth - bounds.zNorth),
  ];
}

/**
 * Which row of the source grid (rows north to south, `sourceRows` of them)
 * belongs at output row `row` of `rows` rows spaced evenly in Mercator.
 * Fractional; the caller rounds to the nearest row.
 */
export function sourceRow(
  row: number,
  rows: number,
  sourceRows: number,
  grid: RasterGrid = LAYER_GRID,
  bounds: SceneBounds = sceneBounds(grid),
): number {
  const z = bounds.zNorth + ((row + 0.5) / rows) * (bounds.zSouth - bounds.zNorth);
  const lonLat = projection.invert?.([
    grid.west, // any x: Mercator's y does not depend on it
    z * 10 + MAP_HEIGHT / 2,
  ]);
  const lat = lonLat ? lonLat[1] : grid.north;
  return ((grid.north - lat) / (grid.north - grid.south)) * sourceRows - 0.5;
}

/** Which baked raster each lifted layer shows. The land wears the skin; government land has none. */
export const SLICE_RASTER: Partial<Record<LandLayer, string>> = {
  soil: "soil-ph",
  climate: "rain",
};

let skin: Promise<THREE.Texture | null> | null = null;

/**
 * The surface of the land: WorldCover classes in natural tints, shaded with
 * elevation, rows already in Mercator (scripts/data/bake-skin.mjs). Resolves
 * null when it does not load, and the land keeps its flat colour.
 */
export function loadSkin(base = ""): Promise<THREE.Texture | null> {
  skin ??= new THREE.TextureLoader()
    .loadAsync(`${base}/data/layers/skin.webp`)
    .then((texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return texture;
    })
    .catch(() => null);
  return skin;
}

/** The rectangle the chart under the model covers (public/data/layers/ground.json). */
export const GROUND_GRID: RasterGrid = { west: 0, east: 50, south: -47, north: -12 };

/**
 * The chart the model stands on: the sea floor tinted by depth and the
 * neighbouring countries in quiet relief (scripts/data/bake-ground.mjs).
 * Resolves null when it does not load, and the page's plain sea shows.
 */
export function loadGround(theme: "light" | "dark", base = ""): Promise<THREE.Texture | null> {
  return new THREE.TextureLoader()
    .loadAsync(`${base}/data/layers/ground-${theme}.webp`)
    .then((texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return texture;
    })
    .catch(() => null);
}

const cache = new Map<string, Promise<THREE.Texture | null>>();

/**
 * Loads a layer's colour raster and resamples its rows into Mercator
 * spacing. Resolves null when the image does not load, so a layer simply
 * keeps its flat colour.
 */
export function loadSliceTexture(layer: LandLayer, base = ""): Promise<THREE.Texture | null> {
  const file = SLICE_RASTER[layer];
  if (!file) return Promise.resolve(null);
  const cached = cache.get(file);
  if (cached) return cached;
  const promise = new Promise<THREE.Texture | null>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onerror = () => resolve(null);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.imageSmoothingEnabled = false;
      const rows = canvas.height;
      const bounds = sceneBounds();
      for (let row = 0; row < rows; row++) {
        const from = Math.min(
          image.naturalHeight - 1,
          Math.max(0, Math.round(sourceRow(row, rows, image.naturalHeight, LAYER_GRID, bounds))),
        );
        ctx.drawImage(image, 0, from, canvas.width, 1, 0, row, canvas.width, 1);
      }
      // Cells with no reading would otherwise draw as black specks.
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = SCENE.blank;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      resolve(texture);
    };
    image.src = `${base}/data/layers/${file}.color.png`;
  });
  cache.set(file, promise);
  return promise;
}
