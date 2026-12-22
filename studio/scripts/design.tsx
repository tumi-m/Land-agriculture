/**
 * Design: what the film and the explainers are made with, staged where a
 * render can reach it, and the still card they share a look with.
 *
 *   the land   the app's own elevation, land cover, soil, rain and chart
 *              grids, copied from ../public/data so a render needs no server
 *   type       the app's typefaces (OFL, licences alongside)
 *   Satori     JSX → SVG title card, with the app's own numbers
 *   SVGO       cleans the card's SVG
 *   resvg      SVG → PNG
 *
 * Writes to studio/public/. Run with `npm run design`.
 */
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import satori from "satori";
import { optimize } from "svgo";
import { Resvg } from "@resvg/resvg-js";
import { COUNTS, SOURCES } from "../src/film/data";
import { PALETTE } from "../src/film/theme";

const STUDIO = join(import.meta.dirname, "..");
const PUBLIC = join(STUDIO, "public");
const OUT = join(PUBLIC, "design");
const FONTS_OUT = join(PUBLIC, "fonts");
for (const dir of [OUT, FONTS_OUT]) mkdirSync(dir, { recursive: true });

cpSync(join(STUDIO, "..", "public", "data"), join(PUBLIC, "data"), { recursive: true });
console.log("design: staged the land's grids");

const packages = join(STUDIO, "node_modules", "@fontsource");
const gentium = (cut: string) => join(packages, "gentium-book-plus", "files", `gentium-book-plus-latin-${cut}.woff`);
const sourceSans = (cut: string) => join(packages, "source-sans-3", "files", `source-sans-3-latin-${cut}.woff`);
for (const [from, to] of [
  [gentium("700-normal"), "gentium-700.woff"],
  [gentium("400-normal"), "gentium-400.woff"],
  [gentium("400-italic"), "gentium-400-italic.woff"],
  [sourceSans("400-normal"), "source-sans-400.woff"],
  [sourceSans("600-normal"), "source-sans-600.woff"],
  [join(packages, "gentium-book-plus", "LICENSE"), "OFL-gentium-book-plus.txt"],
  [join(packages, "source-sans-3", "LICENSE"), "OFL-source-sans-3.txt"],
])
  copyFileSync(from, join(FONTS_OUT, to));
console.log("design: staged the typefaces");

const FONTS = [
  { name: "Gentium Book Plus", data: readFileSync(gentium("700-normal")), weight: 700 as const, style: "normal" as const },
  { name: "Gentium Book Plus", data: readFileSync(gentium("400-normal")), weight: 400 as const, style: "normal" as const },
  { name: "Source Sans 3", data: readFileSync(sourceSans("400-normal")), weight: 400 as const, style: "normal" as const },
];

/** The title card: what the app is, and the three counts it is built on. */
function TitleCard() {
  const row = { display: "flex" } as const;
  return (
    <div style={{ ...row, width: 1920, height: 1080, background: PALETTE.sea, color: PALETTE.ink, fontFamily: "Source Sans 3" }}>
      {/* Satori adds padding to the declared height, so the margin is an
          inset box instead. */}
      <div style={{ ...row, flexDirection: "column", position: "absolute", top: 84, left: 96, right: 96, bottom: 70 }}>
        <div style={{ ...row, fontFamily: "Gentium Book Plus", fontSize: 40 }}>
          <span style={{ fontWeight: 700, marginRight: 12 }}>Asbonge</span> Land Locator
        </div>
        <div style={{ ...row, flexGrow: 1 }} />
        <div style={{ ...row, fontFamily: "Gentium Book Plus", fontWeight: 700, fontSize: 176, lineHeight: 1 }}>Open the land.</div>
        <div style={{ ...row, fontSize: 38, marginTop: 34 }}>
          Where South Africa’s state farmland is, what it is like, and how to apply for it.
        </div>
        <div style={{ ...row, gap: 56, fontSize: 38, marginTop: 64 }}>
          <div>{`${COUNTS.provinces} provinces`}</div>
          <div>{`${COUNTS.districts} districts`}</div>
          <div>{`${COUNTS.notices} lease adverts read`}</div>
        </div>
        <div style={{ ...row, fontSize: 22, marginTop: 14 }}>{SOURCES.notices}</div>
      </div>
    </div>
  );
}

const raw = await satori(<TitleCard />, { width: 1920, height: 1080, fonts: FONTS });
const svg = optimize(raw, { multipass: true, plugins: ["preset-default"] }).data;
writeFileSync(join(OUT, "title-card.svg"), svg);
writeFileSync(join(OUT, "title-card.png"), new Resvg(svg, { fitTo: { mode: "width", value: 1920 } }).render().asPng());
console.log(`design: title card, ${Buffer.byteLength(raw)} → ${Buffer.byteLength(svg)} bytes of SVG`);
