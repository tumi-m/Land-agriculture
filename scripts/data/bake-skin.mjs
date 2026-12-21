/**
 * Bakes the model's surface: ESA WorldCover land cover in natural tints,
 * with the shape of the land shaded in and the major rivers drawn on, so the relief model looks like
 * the ground it stands for instead of a flat slab.
 *
 *   node scripts/data/bake-skin.mjs
 *
 * Nothing is fetched. It reads the land-cover classes and the elevation grid
 * already baked into public/data, and writes
 *   public/data/layers/skin.webp   the surface, rows spaced in Mercator, so
 *                                  a coordinate linear in the scene is exact
 *   public/data/layers/skin.json   bounds, size, sources, dates, the tints
 *
 * The tints are the app's own (scripts/data/raster-colors.json, "tints"); the
 * classes are the measurement. The published WorldCover colours stay on
 * landcover.color.png, for the flat map and its legend.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const LAYERS = "public/data/layers";
const WIDTH = 1600;
const NODATA = 65535;
const WATER = 80;

const cover = JSON.parse(readFileSync(`${LAYERS}/landcover.json`, "utf8"));
const demMeta = JSON.parse(readFileSync("public/data/sa-dem.json", "utf8"));
const { tints } = JSON.parse(readFileSync("scripts/data/raster-colors.json", "utf8")).landcover;

async function twoByte(path, step, offset) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(info.width * info.height);
  for (let i = 0; i < out.length; i++)
    out[i] = (data[i * 4] * 256 + data[i * 4 + 1]) * step - offset;
  return { w: info.width, h: info.height, v: out };
}

const classes = await twoByte(`${LAYERS}/landcover.values.png`, 1, 0);
const dem = await twoByte("public/data/sa-dem.png", demMeta.step, demMeta.offset);

const rivers = JSON.parse(readFileSync("src/data/sa-rivers.json", "utf8"));

/**
 * The sea is water that touches the edge of the data. Left blue it bleeds
 * into the coastline as a fringe, so it takes the nearest land class
 * instead; the model's own outline cuts the coast.
 */
function fillSea({ w, h, v }) {
  const out = Float32Array.from(v);
  const sea = new Uint8Array(v.length);
  const queue = [];
  for (let i = 0; i < v.length; i++)
    if (v[i] === NODATA) {
      sea[i] = 1;
      queue.push(i);
    }
  const around = (i) => {
    const x = i % w;
    return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter(
      (n) => n >= 0 && n < v.length,
    );
  };
  for (let q = 0; q < queue.length; q++)
    for (const n of around(queue[q]))
      if (!sea[n] && v[n] === WATER) {
        sea[n] = 1;
        queue.push(n);
      }
  let edge = [];
  for (let i = 0; i < v.length; i++)
    if (!sea[i] && around(i).some((n) => sea[n])) edge.push(i);
  while (edge.length) {
    const next = [];
    for (const i of edge)
      for (const n of around(i))
        if (sea[n]) {
          sea[n] = 0;
          out[n] = out[i];
          next.push(n);
        }
    edge = next;
  }
  return { w, h, v: out };
}

function blur({ w, h, v }, sigma) {
  const r = Math.ceil(sigma * 3);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma ** 2)));
  const sum = k.reduce((a, b) => a + b);
  const pass = (src, dx, dy) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let t = 0;
        for (let i = -r; i <= r; i++) {
          const X = Math.min(w - 1, Math.max(0, x + i * dx));
          const Y = Math.min(h - 1, Math.max(0, y + i * dy));
          t += src[Y * w + X] * k[i + r];
        }
        out[y * w + x] = t / sum;
      }
    return out;
  };
  return { w, h, v: pass(pass(v, 1, 0), 0, 1) };
}

const toLinear = (c) => (c / 255) ** 2.2;
const toSrgb = (c) => Math.round(Math.min(1, Math.max(0, c)) ** (1 / 2.2) * 255);
const land = fillSea(classes);
const channels = [0, 1, 2].map((c) => {
  const v = new Float32Array(land.v.length);
  for (let i = 0; i < v.length; i++) {
    const hex = tints[String(land.v[i])] ?? tints["20"];
    v[i] = toLinear(parseInt(hex.slice(1 + c * 2, 3 + c * 2), 16));
  }
  // A touch of blur only, so classes meet softly but stay where they are.
  return blur({ ...land, v }, 0.9);
});

const { west, east, south, north } = cover;
const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const height = Math.round(
  (WIDTH * (mercator(north) - mercator(south))) / (((east - west) * Math.PI) / 180),
);
const latitude = (row) => {
  const m = mercator(north) - ((row + 0.5) / height) * (mercator(north) - mercator(south));
  return (Math.atan(Math.exp(m)) * 360) / Math.PI - 90;
};
const at = ({ w, h, v }, u, t) => {
  const fx = Math.min(w - 1, Math.max(0, u * w - 0.5));
  const fy = Math.min(h - 1, Math.max(0, t * h - 0.5));
  const x = Math.min(w - 2, Math.floor(fx));
  const y = Math.min(h - 2, Math.floor(fy));
  const dx = fx - x;
  const dy = fy - y;
  return (
    (v[y * w + x] * (1 - dx) + v[y * w + x + 1] * dx) * (1 - dy) +
    (v[(y + 1) * w + x] * (1 - dx) + v[(y + 1) * w + x + 1] * dx) * dy
  );
};

const wide = blur(dem, 6.3);
const near = blur(dem, 1.8);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pixels = Buffer.alloc(WIDTH * height * 3);
for (let y = 0; y < height; y++) {
  const t = (north - latitude(y)) / (north - south);
  for (let x = 0; x < WIDTH; x++) {
    const u = (x + 0.5) / WIDTH;
    const metres = at(dem, u, t);
    // Valleys darker and ridges lighter than their surroundings, at two
    // scales: shading that stays right whichever way the model is turned.
    const shade =
      clamp(1 + (metres - at(wide, u, t)) / 520, 0.72, 1.18) *
      clamp(1 + (metres - at(near, u, t)) / 420, 0.78, 1.16) *
      (0.9 + 0.16 * clamp(metres / 2400, 0, 1));
    for (let c = 0; c < 3; c++)
      pixels[(y * WIDTH + x) * 3 + c] = toSrgb(at(channels[c], u, t) * shade);
  }
}
// The major rivers are drawn into the surface, so they lie on the land and
// travel with a province when it is lifted out.
const paths = rivers.features.flatMap(({ geometry: g }) =>
  (g.type === "MultiLineString" ? g.coordinates : [g.coordinates]).map(
    (line) =>
      `<path d="M${line
        .map(([lon, lat]) => {
          const x = ((lon - west) / (east - west)) * WIDTH;
          const y = ((mercator(north) - mercator(lat)) / (mercator(north) - mercator(south))) * height;
          return `${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join("L")}"/>`,
  ),
);
const water = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}"><g fill="none" stroke="${tints["80"]}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${paths.join("")}</g></svg>`,
);
const info = await sharp(pixels, { raw: { width: WIDTH, height, channels: 3 } })
  .composite([{ input: water }])
  .webp({ quality: 80 })
  .toFile(`${LAYERS}/skin.webp`);
writeFileSync(
  `${LAYERS}/skin.json`,
  JSON.stringify(
    {
      layer: "skin",
      west,
      south,
      east,
      north,
      width: WIDTH,
      height,
      projection: "Mercator rows",
      resolution: "land cover on a grid under 2 km, shaded with elevation on a ~2.3 km grid",
      source: `${cover.source}; elevation Mapzen / USGS / SRTM; rivers Natural Earth`,
      licence: cover.licence,
      date: cover.date,
      legend: cover.legend,
      tints,
    },
    null,
    2,
  ) + "\n",
);
console.log(`skin.webp ${WIDTH}×${height}, ${(info.size / 1024).toFixed(0)} KB`);
