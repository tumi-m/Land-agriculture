/**
 * Render: the film to a high-quality master, which review checks and ship
 * encodes from. Remotion drives a headless Chromium; set REMOTION_BROWSER to
 * use one already installed, and REMOTION_GL=swangle where there is no GPU.
 *
 * A browser draws all its 3D on one thread, so more tabs do not help without
 * a GPU but more browsers do. REMOTION_PARTS renders that many stretches of
 * the film at once and joins them. The score goes on at the end, whole, so
 * there is no seam in it.
 */
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DURATION } from "../src/film/timeline";
import { MASTER, OUT, STUDIO, brief, ffmpeg } from "./media";

const gl = process.env.REMOTION_GL ?? "angle";
const parts = Math.max(1, Number(process.env.REMOTION_PARTS ?? (gl === "swangle" ? 4 : 1)));
const PARTS = join(OUT, "parts");
rmSync(PARTS, { recursive: true, force: true });
mkdirSync(PARTS, { recursive: true });

const remotion = (args: string[]) =>
  new Promise<void>((done, fail) => {
    const run = spawn("npx", ["remotion", ...args], { cwd: STUDIO, stdio: ["ignore", "inherit", "inherit"] });
    run.on("exit", (code) => (code === 0 ? done() : fail(new Error(`remotion ${args[0]} exited with ${code}`))));
  });

const started = Date.now();
const bundle = join(OUT, "bundle");
await remotion(["bundle", "src/index.ts", `--out-dir=${bundle}`, "--log=error"]);

const each = Math.ceil(DURATION / parts);
const files = Array.from({ length: parts }, (_, i) => join(PARTS, `${i}.mp4`));
await Promise.all(
  files.map((file, i) =>
    remotion([
      "render",
      bundle,
      brief.composition,
      file,
      `--frames=${i * each}-${Math.min(DURATION, (i + 1) * each) - 1}`,
      "--muted",
      "--codec=h264",
      "--crf=12",
      "--jpeg-quality=95",
      `--gl=${gl}`,
      "--timeout=120000",
      ...(parts > 1 ? ["--concurrency=1", "--log=error"] : []),
      ...(process.env.REMOTION_BROWSER ? [`--browser-executable=${process.env.REMOTION_BROWSER}`] : []),
      ...(process.env.SITE_URL ? [`--props=${JSON.stringify({ siteUrl: process.env.SITE_URL })}`] : []),
    ]),
  ),
);

const list = join(PARTS, "parts.txt");
writeFileSync(list, files.map((file) => `file '${file}'`).join("\n"));
const score = join(STUDIO, "public", "sound", "score.wav");
ffmpeg([
  ...["-f", "concat", "-safe", "0", "-i", list, "-i", score],
  ...["-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k"],
  ...["-t", String(DURATION / brief.fps), "-movflags", "+faststart", MASTER],
]);
console.log(`render: ${MASTER} in ${Math.round((Date.now() - started) / 1000)} s`);
