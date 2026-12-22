/**
 * Bakes what the model stands on: a chart of the sea around South Africa,
 * tinted by depth, with the neighbouring countries as pale, quiet relief.
 *
 *   node scripts/data/bake-ground.mjs [borders.geojson]
 *
 * Writes public/data/layers/ground-light.webp, ground-dark.webp and
 * ground.json. Rows are spaced in Mercator, like the skin. The tints step at
 * the depths a printed chart uses, under fine depth contours and a graticule.
 * They stay within a few shades of the page's own sea so words can be set on
 * them, and fade to nothing at the edges, where the page's sea takes over.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { blur, elevation, hillshade, mercator } from "./terrarium.mjs";

const OUT = "public/data/layers";
const BOX = { west: 0, east: 50, south: -47, north: -12 };
const WIDTH = 2400;
const BORDERS =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_boundary_lines_land.geojson";
const { tints } = JSON.parse(readFileSync("scripts/data/raster-colors.json", "utf8")).ground;
/** Depths in metres where the tint changes. */
const STEPS = [0, 200, 1000, 2500, 4000];
/** Depths a line is drawn at, in the borders' own colour. */
const CONTOURS = [100, 200, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000];
/** Degrees between the lines of longitude and latitude. */
const GRATICULE = 5;

const heights = await elevation(BOX, 6, WIDTH);
const { w, h } = heights;
const cell = ((BOX.east - BOX.west) * 111_320 * Math.cos((29 * Math.PI) / 180)) / w;
const land = blur({ w, h, v: heights.v.map((m) => Math.max(0, m)) }, 0.7);
const shade = hillshade(land, cell, 12);
const flat = hillshade({ w: 1, h: 1, v: new Float32Array(1) }, cell, 1).v[0];
// Survey tracks and single soundings are not worth drawing at this size.
const floor = blur({ w, h, v: heights.v.map((m) => Math.min(60, m)) }, 3.2);

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp01(x) ** 2 * (3 - 2 * clamp01(x));

const borders = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], "utf8"))
  : await (await fetch(BORDERS)).json();
const line = (points) =>
  `M${points
    .map(([lon, lat]) => {
      const x = ((lon - BOX.west) / (BOX.east - BOX.west)) * w;
      const y = ((mercator(BOX.north) - mercator(lat)) / (mercator(BOX.north) - mercator(BOX.south))) * h;
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("L")}`;
const paths = borders.features
  .flatMap(({ geometry: g }) => (g.type === "MultiLineString" ? g.coordinates : [g.coordinates]))
  .filter((l) => l.some(([x, y]) => x > BOX.west && x < BOX.east && y > BOX.south && y < BOX.north))
  .map(line)
  .join("");
const across = (lon) => (((lon - BOX.west) / (BOX.east - BOX.west)) * w).toFixed(1);
const down = (lat) =>
  (((mercator(BOX.north) - mercator(lat)) / (mercator(BOX.north) - mercator(BOX.south))) * h).toFixed(1);
let graticule = "";
for (let lon = BOX.west; lon <= BOX.east; lon += GRATICULE) graticule += `M${across(lon)} 0V${h}`;
for (let lat = Math.ceil(BOX.south / GRATICULE) * GRATICULE; lat <= BOX.north; lat += GRATICULE)
  graticule += `M0 ${down(lat)}H${w}`;

for (const [theme, set] of Object.entries(tints)) {
  const sea = set.sea.map(rgb);
  const [low, high] = [rgb(set.landShade), rgb(set.landLight)];
  const pale = rgb(set.land);
  const ink = rgb(set.border);
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const depth = -floor.v[i];
      // Each step is a pixel or two wide, so the contours are crisp but not jagged.
      const dx = floor.v[Math.min(w - 1, x + 1) + y * w] - floor.v[Math.max(0, x - 1) + y * w];
      const dy = floor.v[x + Math.min(h - 1, y + 1) * w] - floor.v[x + Math.max(0, y - 1) * w];
      const slope = Math.max(4, Math.hypot(dx, dy));
      let colour = sea[0];
      STEPS.slice(1).forEach((step, s) => {
        colour = mix(colour, sea[s + 1], clamp01((depth - step) / slope + 0.5));
      });
      // On a floor almost flat a line would spread into a stain, so it is let go.
      const steep = Math.hypot(dx, dy) / 2;
      const line = Math.max(0, ...CONTOURS.map((c) => 1 - Math.abs(depth - c) / (0.9 * steep + 0.01)));
      colour = mix(colour, ink, set.lines * line * clamp01((steep - 3) / 6));
      const lit = (shade.v[i] - flat) * set.relief;
      const ground = lit > 0 ? mix(pale, high, clamp01(lit)) : mix(pale, low, clamp01(-lit));
      colour = mix(colour, ground, clamp01(heights.v[i] / 30 + 0.5));
      const u = x / w;
      const v = y / h;
      const edge = smooth(Math.min(u, 1 - u) / 0.16) * smooth(Math.min(v, 1 - v) / 0.16);
      pixels.set([...colour.map(Math.round), Math.round(edge * 255)], i * 4);
    }
  const frontier = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${paths}" fill="none" stroke="${set.border}" stroke-width="1.6" stroke-dasharray="7 4" stroke-linejoin="round"/><path d="${graticule}" fill="none" stroke="${set.border}" stroke-width="1" stroke-opacity="${set.lines}"/></svg>`,
  );
  const info = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
    .composite([{ input: frontier, blend: "atop" }])
    .webp({ quality: 82, alphaQuality: 60, smartSubsample: true })
    .toFile(`${OUT}/ground-${theme}.webp`);
  console.log(`ground-${theme}.webp ${w}×${h}, ${(info.size / 1024).toFixed(0)} KB`);
}
writeFileSync(
  `${OUT}/ground.json`,
  JSON.stringify(
    {
      layer: "ground",
      ...BOX,
      width: w,
      height: h,
      projection: "Mercator rows",
      resolution: "about 2 km",
      source: "Mapzen Terrain Tiles (land: SRTM, sea floor: ETOPO1); borders Natural Earth 1:50m",
      steps: STEPS,
      tints,
    },
    null,
    2,
  ) + "\n",
);
