/**
 * Bakes the one side of Eswatini that South Africa's own boundary does not
 * give: its border with Mozambique, from Natural Earth 1:50m. src/lib/geo.ts
 * joins it to the South African side, so the two pieces of land meet exactly.
 *
 *   node scripts/data/bake-eswatini.mjs [countries.geojson]
 *
 * Writes src/data/eswatini-east.json.
 */
import { readFileSync, writeFileSync } from "node:fs";

const COUNTRIES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";
const world = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await (await fetch(COUNTRIES)).json();

const country = (code) => world.features.find((f) => f.properties.ADM0_A3 === code).geometry;
const rings = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat();
const key = (p) => p.map((n) => n.toFixed(5)).join();

const next = new Set(rings(country("MOZ")).flat().map(key));
const ring = rings(country("SWZ"))[0].slice(0, -1);
// Turn the ring until it starts on the border, then keep the shared run.
const first = ring.findIndex((p, i) => next.has(key(p)) && !next.has(key(ring.at(i - 1))));
const turned = [...ring.slice(first), ...ring.slice(0, first)];
const line = turned.slice(0, turned.findIndex((p) => !next.has(key(p))));
line.sort((a, b) => b[1] - a[1]);

writeFileSync(
  "src/data/eswatini-east.json",
  JSON.stringify({
    source: "Natural Earth 1:50m, admin 0 countries",
    licence: "Public domain",
    resolution: "1:50 000 000",
    line: line.map((p) => p.map((n) => Number(n.toFixed(4)))),
  }) + "\n",
);
console.log(`eswatini: ${line.length} points, north to south`);
