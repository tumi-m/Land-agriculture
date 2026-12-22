// Cuts the land cover and soil grids into small tiles, so that reading one
// spot fetches 12 kB and not three country-wide pictures.
//
//   node scripts/data/bake-spots.mjs
//
// A tile is TILE × TILE cells of land cover, then of soil pH, then of clay,
// one byte a cell: the code stored in the layer's own values.png, which its
// sidecar's step and offset turn back into a figure. 255 is not recorded.
// Tiles with nothing in them are not written. Never touches the network.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const IN = "public/data/layers";
const OUT = "public/data/spots";
const LAYERS = ["landcover", "soil-ph", "soil-clay"];
const TILE = 64;
const NOTHING = 255;

const grids = LAYERS.map((layer) => {
  const meta = JSON.parse(readFileSync(`${IN}/${layer}.json`, "utf8"));
  const png = PNG.sync.read(readFileSync(`${IN}/${layer}.values.png`));
  if (png.width !== meta.width || png.height !== meta.height) throw new Error(`${layer}: size differs from its sidecar`);
  const codes = new Uint8Array(png.width * png.height);
  for (let i = 0; i < codes.length; i++) {
    const high = png.data[i * 4];
    const low = png.data[i * 4 + 1];
    if (high === meta.nodata && low === meta.nodata) codes[i] = NOTHING;
    else if (high === 0 && low < NOTHING) codes[i] = low;
    else throw new Error(`${layer}: code ${high * 256 + low} does not fit a byte`);
  }
  return { width: png.width, height: png.height, codes };
});

const [{ width, height }] = grids;
if (grids.some((g) => g.width !== width || g.height !== height)) throw new Error("the grids differ in size");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
let written = 0;
for (let row = 0; row * TILE < height; row++)
  for (let col = 0; col * TILE < width; col++) {
    const tile = new Uint8Array(TILE * TILE * grids.length).fill(NOTHING);
    grids.forEach(({ codes }, layer) => {
      for (let y = 0; y < Math.min(TILE, height - row * TILE); y++)
        for (let x = 0; x < Math.min(TILE, width - col * TILE); x++)
          tile[layer * TILE * TILE + y * TILE + x] = codes[(row * TILE + y) * width + col * TILE + x];
    });
    if (tile.every((v) => v === NOTHING)) continue;
    writeFileSync(`${OUT}/${col}-${row}.bin`, tile);
    written++;
  }
console.log(`bake-spots: ${written} tiles of ${TILE} × ${TILE} cells`);
