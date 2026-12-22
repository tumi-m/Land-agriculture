/**
 * Elevation and sea-floor depth over a rectangle, from the same Terrarium
 * tiles the elevation grid and the atlas use (Mapzen; SRTM on land, ETOPO1
 * at sea). Tiles are cached beside the scripts, out of git.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const CACHE = new URL("../.cache-dem/", import.meta.url);
const TILE = 256;
mkdirSync(CACHE, { recursive: true });

export const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

async function tile(z, x, y) {
  const file = new URL(`${z}-${x}-${y}.png`, CACHE);
  if (!existsSync(file)) {
    const res = await fetch(
      `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    );
    if (!res.ok) throw new Error(`tile ${z}/${x}/${y} responded ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return sharp(readFileSync(file)).removeAlpha().raw().toBuffer();
}

/** Metres above sea level on a grid `width` across, rows evenly spaced in Mercator. */
export async function elevation({ west, east, south, north }, z, width) {
  const world = TILE * 2 ** z;
  const px = (lon) => ((lon + 180) / 360) * world;
  const py = (lat) => (0.5 - mercator(lat) / (2 * Math.PI)) * world;
  const [x0, x1, y0, y1] = [px(west), px(east), py(north), py(south)];
  const [c0, c1, r0, r1] = [x0, x1, y0, y1].map((p) => Math.floor(p / TILE));
  const w = (c1 - c0 + 1) * TILE;
  const h = (r1 - r0 + 1) * TILE;
  const field = new Float32Array(w * h);
  const jobs = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) jobs.push([c, r]);
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let job; (job = jobs.pop()); ) {
        const [c, r] = job;
        const data = await tile(z, c, r);
        for (let i = 0; i < TILE * TILE; i++)
          field[((r - r0) * TILE + Math.floor(i / TILE)) * w + (c - c0) * TILE + (i % TILE)] =
            data[i * 3] * 256 + data[i * 3 + 1] + data[i * 3 + 2] / 256 - 32768;
      }
    }),
  );
  const height = Math.round((width * (y1 - y0)) / (x1 - x0));
  const out = new Float32Array(width * height);
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const fx = x0 + ((col + 0.5) / width) * (x1 - x0) - c0 * TILE - 0.5;
      const fy = y0 + ((row + 0.5) / height) * (y1 - y0) - r0 * TILE - 0.5;
      const x = Math.min(w - 2, Math.max(0, Math.floor(fx)));
      const y = Math.min(h - 2, Math.max(0, Math.floor(fy)));
      const dx = fx - x;
      const dy = fy - y;
      out[row * width + col] =
        (field[y * w + x] * (1 - dx) + field[y * w + x + 1] * dx) * (1 - dy) +
        (field[(y + 1) * w + x] * (1 - dx) + field[(y + 1) * w + x + 1] * dx) * dy;
    }
  return { w: width, h: height, v: out };
}

/** A Gaussian blur, edges held. */
export function blur({ w, h, v }, sigma) {
  const r = Math.ceil(sigma * 3);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma ** 2)));
  const sum = k.reduce((a, b) => a + b);
  const pass = (src, dx, dy) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let t = 0;
        for (let i = -r; i <= r; i++)
          t +=
            src[
              Math.min(h - 1, Math.max(0, y + i * dy)) * w + Math.min(w - 1, Math.max(0, x + i * dx))
            ] * k[i + r];
        out[y * w + x] = t / sum;
      }
    return out;
  };
  return { w, h, v: pass(pass(v, 1, 0), 0, 1) };
}

/**
 * How brightly each cell faces a low sun, 0–1, with flat ground at `flat`.
 * `metres` is the ground a cell covers; `drama` exaggerates the slopes.
 */
export function hillshade({ w, h, v }, metres, drama, sun = [-0.6, 0.56, -0.57]) {
  const out = new Float32Array(v.length);
  const l = Math.hypot(...sun);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const at = (X, Y) => v[Math.min(h - 1, Math.max(0, Y)) * w + Math.min(w - 1, Math.max(0, X))];
      const nx = (-(at(x + 1, y) - at(x - 1, y)) * drama) / (2 * metres);
      const nz = (-(at(x, y + 1) - at(x, y - 1)) * drama) / (2 * metres);
      out[y * w + x] = Math.max(
        0,
        (nx * sun[0] + sun[1] + nz * sun[2]) / (l * Math.hypot(nx, 1, nz)),
      );
    }
  return { w, h, v: out };
}
