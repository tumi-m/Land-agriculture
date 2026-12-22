// Photographs the assembled model for the poster shown before the first
// frame, and when 3D cannot start. Run it again whenever the relief, its
// colours or its light change: `npm run poster` against a running server
// (POSTER_URL, http://127.0.0.1:3000 by default).
import { mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const URL_BASE = process.env.POSTER_URL ?? "http://127.0.0.1:3000";
// A phone sees the land from higher up (presetDirection), so it has its own.
const SHOTS = [
  { name: "model", size: { width: 1200, height: 900 }, scale: 1 },
  { name: "phone", size: { width: 390, height: 844 }, scale: 2 },
];
mkdirSync("public/poster", { recursive: true });

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const photograph = async ({ name, size, scale }, theme) => {
  const page = await browser.newPage({
    viewport: size,
    deviceScaleFactor: scale,
    reducedMotion: "reduce",
  });
  await page.addInitScript((t) => {
    localStorage.setItem("all-theme", t);
    // The scene drops its resolution on a slow machine; a photograph must not.
    const sharp = () => (document.documentElement.dataset.quality = "full");
    if (document.documentElement) sharp();
    else new MutationObserver((_, o) => (sharp(), o.disconnect())).observe(document, { childList: true });
  }, theme);
  // The land alone: the chart under it arrives with the live model.
  await page.route("**/ground-*.webp", (route) => route.abort());
  await page.goto(URL_BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".anatomy-stage[data-settled='true']", { timeout: 60_000 });
  // The land alone, on nothing: the page paints its own sea behind it.
  await page.addStyleTag({
    content: `*, *::before, *::after { background: transparent !important; }
      body * { visibility: hidden !important; }
      .anatomy-canvas, .anatomy-canvas * { visibility: visible !important; }
      .site-header, .stage-title, .stage-dock, .stage-key, nextjs-portal { display: none !important; }`,
  });
  await page.setViewportSize({ width: size.width, height: size.height + 1 });
  await page.waitForTimeout(5_000);
  const shot = await page.screenshot({ omitBackground: true });
  const webp = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    const ink = canvas.getContext("2d", { willReadFrequently: true });
    canvas.width = image.width;
    canvas.height = image.height;
    ink.drawImage(image, 0, 0);
    // Trimmed to the land and its shadow, so the page can size it exactly.
    const { data } = ink.getImageData(0, 0, canvas.width, canvas.height);
    const box = { left: Infinity, top: Infinity, right: 0, bottom: 0 };
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 8) continue;
      const x = ((i - 3) / 4) % canvas.width;
      const y = Math.floor((i - 3) / 4 / canvas.width);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
    canvas.width = box.right - box.left + 1;
    canvas.height = box.bottom - box.top + 1;
    ink.drawImage(image, -box.left, -box.top);
    return canvas.toDataURL("image/webp", 0.8).split(",")[1];
  }, shot.toString("base64"));
  const file = `public/poster/${name}-${theme}.webp`;
  await writeFile(file, Buffer.from(webp, "base64"));
  console.log(`poster: ${file}, ${Math.round((webp.length * 0.75) / 1024)} kB`);
  await page.close();
};
for (const shot of SHOTS)
  await Promise.all([photograph(shot, "light"), photograph(shot, "dark")]);
await browser.close();
