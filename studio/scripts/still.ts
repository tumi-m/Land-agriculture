/**
 * Still: the film's opening picture without its words, for the app's share
 * cards, which set their own words over it (src/app/share-card.tsx). Rendered
 * at the card's width and cropped to its height.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { OUT, STUDIO, brief, ffmpeg } from "./media";

const FRAME = 100;
const still = join(OUT, "share.png");
const args = [
  ...["remotion", "still", "src/index.ts", brief.composition, still],
  ...[`--frame=${FRAME}`, `--gl=${process.env.REMOTION_GL ?? "angle"}`, "--timeout=120000", "--log=error"],
  `--props=${JSON.stringify({ wordless: true })}`,
];
if (process.env.REMOTION_BROWSER) args.push(`--browser-executable=${process.env.REMOTION_BROWSER}`);
execFileSync("npx", args, { cwd: STUDIO, stdio: "inherit" });

const card = join(STUDIO, "..", "src", "assets", "share", "land.jpg");
ffmpeg(["-i", still, "-vf", "scale=1200:-1:flags=lanczos,crop=1200:630", "-q:v", "2", card]);
console.log(`still: ${card}`);
