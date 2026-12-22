// Says in words where a failed screenshot differs, so a failed run can be read
// from its log. Each cell is a tenth of the frame's width and a twentieth of
// its height, with the share of its pixels that changed, in percent, and the
// box that holds every change.
//   node scripts/shot-diff.mjs [folder]   (test-results/artifacts by default)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const root = process.argv[2] ?? "test-results/artifacts";
const failed = existsSync(root)
  ? readdirSync(root, { recursive: true })
      .filter((file) => file.endsWith("-actual.png"))
      .filter((file) => existsSync(join(root, file.replace("-actual", "-expected"))))
  : [];
if (!failed.length) {
  console.log(`shot-diff: no failed comparisons in ${root}`);
  process.exit(0);
}

const COLUMNS = 10;
const ROWS = 20;
const browser = await chromium.launch();
const page = await browser.newPage();
const read = (file) => readFileSync(join(root, file)).toString("base64");
for (const file of failed) {
  const { width, height, cells, box } = await page.evaluate(
    async ({ sources, COLUMNS, ROWS }) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ink = canvas.getContext("2d", { willReadFrequently: true });
          ink.drawImage(image, 0, 0);
          return ink.getImageData(0, 0, canvas.width, canvas.height);
        }),
      );
      const { width, height } = a;
      const cells = Array.from({ length: ROWS }, () => Array(COLUMNS).fill(0));
      const box = [width, height, 0, 0];
      for (let y = 0; y < Math.min(height, b.height); y++)
        for (let x = 0; x < Math.min(width, b.width); x++) {
          const i = 4 * (y * width + x);
          const j = 4 * (y * b.width + x);
          const apart = Math.max(...[0, 1, 2].map((c) => Math.abs(a.data[i + c] - b.data[j + c])));
          if (apart < 40) continue;
          cells[Math.floor((y / height) * ROWS)][Math.floor((x / width) * COLUMNS)]++;
          box[0] = Math.min(box[0], x);
          box[1] = Math.min(box[1], y);
          box[2] = Math.max(box[2], x);
          box[3] = Math.max(box[3], y);
        }
      return { width, height, cells, box };
    },
    { sources: [read(file.replace("-actual", "-expected")), read(file)], COLUMNS, ROWS },
  );
  const area = (width / COLUMNS) * (height / ROWS);
  console.log(`\nshot-diff: ${file}, ${width}x${height}, changes within x ${box[0]}-${box[2]}, y ${box[1]}-${box[3]}`);
  cells.forEach((row, i) => {
    const from = String(Math.round((i * height) / ROWS)).padStart(5);
    console.log(from, row.map((n) => (n ? ((100 * n) / area).toFixed(1) : ".").padStart(6)).join(""));
  });
}
await browser.close();
