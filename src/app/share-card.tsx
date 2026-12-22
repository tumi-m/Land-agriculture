/**
 * The image a link to the site unfurls into: the film's opening picture, with
 * the page's own words set over the sea. Satori (through next/og) draws it at
 * build time from the app's numbers, in the app's typefaces, with the source
 * and date under the figures as on every screen of the app.
 *
 * The picture is a still from the studio (`npm run still` in studio/).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { PAGE } from "@/design/ramps";

export const SHARE_SIZE = { width: 1200, height: 630 };

const asset = (file: string) => readFile(join(process.cwd(), "src/assets", file));

/** The app's two typefaces, as Satori takes them. */
export async function shareFonts() {
  const [letter, text] = await Promise.all([
    asset("fonts/gentium-book-plus-700.woff"),
    asset("fonts/source-sans-3-400.woff"),
  ]);
  return [
    { name: "Letter", data: letter, weight: 700 as const, style: "normal" as const },
    { name: "Text", data: text, weight: 400 as const, style: "normal" as const },
  ];
}

export async function shareCard({
  headline,
  subtitle,
  figures,
  source,
}: {
  /** Set as given, one line each. */
  headline: string[];
  subtitle: string;
  figures: string[];
  source: string;
}) {
  const [fonts, land] = await Promise.all([shareFonts(), asset("share/land.jpg")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAGE.sea, color: PAGE.ink, fontFamily: "Text" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws plain images only. */}
        <img
          alt=""
          src={`data:image/jpeg;base64,${land.toString("base64")}`}
          width={SHARE_SIZE.width}
          height={SHARE_SIZE.height}
          style={{ position: "absolute", top: 0, left: 0 }}
        />
        {/* Satori adds padding to a box's size, so the margin is an inset box. */}
        <div style={{ position: "absolute", top: 48, left: 60, width: 440, bottom: 40, display: "flex", flexDirection: "column" }}>
          <div style={{ fontFamily: "Letter", fontSize: 27 }}>Asbonge Land Locator</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 52, fontFamily: "Letter", fontSize: 82, letterSpacing: -1.4, lineHeight: 0.98 }}>
            {headline.map((line) => (
              <div key={line} style={{ whiteSpace: "nowrap" }}>
                {line}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 25, lineHeight: 1.3, marginTop: 24, width: 310 }}>{subtitle}</div>
          <div style={{ display: "flex", flexGrow: 1 }} />
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Letter", fontSize: 24, lineHeight: 1.25 }}>
            {figures.map((f) => (
              <div key={f}>{f}</div>
            ))}
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.3, marginTop: 8, width: 390 }}>{source}</div>
        </div>
      </div>
    ),
    {
      ...SHARE_SIZE,
      fonts,
    },
  );
}
