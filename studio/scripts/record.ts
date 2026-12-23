/**
 * Record: the app itself, used by one finger, for the film's phone to show.
 *
 * It drives the running app in a phone-sized browser and steps the page's
 * clock a thirtieth of a second at a time, so every frame is caught however
 * slowly this machine draws. Nothing is mocked and nothing is retouched: the
 * frames are the app's own, with the place of the finger kept beside them.
 *
 *   npm run build && npx next start -p 3130      in the repo root
 *   APP_URL=http://localhost:3130 npm run record
 *
 * Three takes, each in its own browser at the same time. Writes
 * public/app/<take>/NNNN.jpg, and src/film/takes.json with their lengths,
 * their marks and where the finger is.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { PHONE } from "../src/film/phone";
import { STUDIO, brief } from "./media";

const APP = process.env.APP_URL ?? "http://localhost:3130";
const DIR = join(STUDIO, "public", "app");
const FPS = brief.fps;

/** x and y on the page, in the app's pixels. */
type Finger = [x: number, y: number] | null;

const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

class Take {
  readonly touch: Finger[] = [];
  readonly marks: Record<string, number> = {};
  finger: Finger = null;
  constructor(
    readonly name: string,
    readonly page: Page,
  ) {}

  mark(name: string) {
    this.marks[name] = this.touch.length;
  }

  async frames(count: number, each?: (t: number) => Promise<void> | void) {
    for (let i = 0; i < count; i++) {
      const shot = this.touch.length;
      await each?.((i + 1) / count);
      await this.page.clock.runFor(Math.round(((shot + 1) * 1000) / FPS) - Math.round((shot * 1000) / FPS));
      await this.stepStyles(1000 / FPS);
      await this.page.screenshot({
        path: join(DIR, this.name, `${String(shot).padStart(4, "0")}.jpg`),
        type: "jpeg",
        quality: 92,
        animations: "allow",
        caret: "hide",
      });
      this.touch.push(this.finger);
    }
  }

  /** Moves CSS transitions and animations on by hand: they keep their own clock. */
  private stepStyles(ms: number) {
    return this.page.evaluate((by) => {
      const at = ((window as unknown as { __at?: WeakMap<Animation, number> }).__at ??= new WeakMap());
      for (const a of document.getAnimations()) {
        // One driven by scrolling follows the scrolling.
        if (a.timeline !== document.timeline) continue;
        const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
        // One that ended before the take began stays ended.
        const now = at.has(a) ? at.get(a)! + by : a.playState === "finished" ? end + by : 0;
        at.set(a, now);
        if (now - by >= end) continue;
        if (now >= end) a.finish();
        else {
          a.pause();
          a.currentTime = now;
        }
      }
    }, ms);
  }

  /** A tap: down for five frames, and up. */
  async tap(at: string | [number, number], role: "button" | "link" = "button") {
    if (typeof at === "string") {
      const box = await this.page.getByRole(role, { name: at }).first().boundingBox();
      if (!box) throw new Error(`"${at}" is not on the page`);
      at = [box.x + box.width / 2, box.y + box.height / 2];
    }
    this.finger = at;
    await this.frames(5);
    await this.page.touchscreen.tap(...at);
    this.finger = null;
  }

  /** Scrolls the page, or something on it, the way a finger pushes it. */
  async push(selector: string, by: number, count: number, byHand = true) {
    const from = await this.page.evaluate((s) => document.querySelector(s)!.scrollTop, selector);
    await this.frames(count, async (t) => {
      const top = from + by * smooth(t);
      await this.page.evaluate(([s, y]) => document.querySelector(s)!.scrollTo({ top: y, behavior: "instant" }), [
        selector,
        top,
      ] as const);
      // A flick: the finger lifts off and the page runs on.
      const moved = by * smooth(t);
      this.finger = byHand && moved < 190 ? [PHONE.page.width * 0.66, PHONE.page.height * 0.86 - moved] : null;
    });
    this.finger = null;
  }
}

/** Names are drawn in the model's own canvas, so a finger goes to a place on the page. */
const WESTERN_CAPE: [number, number] = [122, 540];
const CAPE_WINELANDS: [number, number] = [112, 418];

const TAKES: Record<string, { open: string; settle?: string; play: (take: Take) => Promise<void> }> = {
  /** The country comes apart, then a province, then a district. */
  open: {
    open: "/",
    settle: ".anatomy-stage[data-settled='true']",
    play: async (take) => {
      const { page } = take;
      take.mark("still");
      await take.frames(8);
      const rail = (await page.getByRole("slider").first().boundingBox())!;
      const [x0, x1, y] = [rail.x + 13, rail.x + rail.width - 13, rail.y + rail.height / 2];
      take.finger = [x0, y];
      take.mark("press");
      await take.frames(6);
      await page.mouse.move(x0, y);
      await page.mouse.down();
      take.mark("pull");
      await take.frames(50, async (t) => {
        const x = x0 + (x1 - x0) * smooth(t);
        await page.mouse.move(x, y);
        take.finger = [x, y];
      });
      await page.mouse.up();
      take.finger = null;
      take.mark("apart");
      await take.frames(26);
      take.mark("province");
      await take.tap(WESTERN_CAPE);
      await take.frames(62);
      take.mark("district");
      await take.tap(CAPE_WINELANDS);
      await take.frames(70);
    },
  },
  /** Back to the whole country, and the adverts. */
  adverts: {
    open: "/?at=district:WC:cape-winelands-district",
    settle: ".anatomy-stage[data-settled='true']",
    play: async (take) => {
      take.mark("still");
      await take.frames(4);
      take.mark("country");
      await take.tap("South Africa");
      await take.frames(60);
      take.mark("adverts");
      if (await take.page.getByRole("button", { name: "See the adverts" }).count()) await take.tap("See the adverts");
      await take.frames(30);
      take.mark("list");
      await take.push(".panel-body", 430, 46);
      await take.frames(16);
      // On to the questions: the film cuts to the next take as the finger lifts.
      take.mark("ask");
      const ask = (await take.page.getByRole("link", { name: "Find my route" }).first().boundingBox())!;
      take.finger = [ask.x + ask.width / 2, ask.y + ask.height / 2];
      await take.frames(6);
    },
  },
  /** The four questions, answered. */
  route: {
    open: "/guide#route",
    play: async (take) => {
      const { page } = take;
      take.mark("still");
      await take.frames(12);
      const answers = ["Western Cape", "Household plus some sales", "In my own name", "None of these"];
      for (const [i, answer] of answers.entries()) {
        const at = async () => (await page.getByRole("button", { name: answer }).or(page.locator("label", { hasText: answer })).first().boundingBox())!;
        const box = await at();
        if (box.y > PHONE.page.height * 0.62) await take.push("html", box.y - PHONE.page.height * 0.42, 20);
        const now = await at();
        take.mark(`answer${i + 1}`);
        await take.tap([now.x + now.width / 2, now.y + now.height / 2]);
        await take.frames(8);
      }
      take.mark("see");
      const see = (await page.getByRole("link", { name: "See my route" }).boundingBox())!;
      take.finger = [see.x + see.width / 2, see.y + see.height / 2];
      await take.frames(5);
      // The link scrolls to the answer; the browser would do that on its own clock.
      const by = await page.evaluate(() => document.querySelector("#my-route")!.getBoundingClientRect().top - 120);
      take.mark("answer");
      await take.push("html", by, 30, false);
      await take.frames(26);
      // On down to the office that takes the form, and no further: under it
      // are officials' own names and numbers, which a film should not carry.
      const office = await page.evaluate(() => {
        const heads = [...document.querySelectorAll("#my-route h3, #my-route h4")];
        return heads.find((h) => h.textContent === "Where your application goes")!.getBoundingClientRect().top - 562;
      });
      take.mark("office");
      await take.push("html", office, 48);
      await take.frames(26);
    },
  },
};

async function record(name: string) {
  const { open, settle, play } = TAKES[name];
  rmSync(join(DIR, name), { recursive: true, force: true });
  mkdirSync(join(DIR, name), { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.REMOTION_BROWSER,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const context = await browser.newContext({
    viewport: { width: PHONE.page.width, height: PHONE.page.height },
    deviceScaleFactor: PHONE.scale,
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
    locale: "en-ZA",
    timezoneId: "Africa/Johannesburg",
  });
  // The app draws plainly where there is no graphics card. This is not a race.
  await context.addInitScript(`{
    const full = () => document.documentElement && (document.documentElement.dataset.quality = "full");
    full();
    new MutationObserver(full).observe(document, { childList: true });
  }`);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => console.error(`${name}:`, e.message));
  await page.clock.install();
  await page.goto(APP + open, { waitUntil: "domcontentloaded" });
  if (settle) await page.locator(settle).waitFor();
  await page.waitForTimeout(4000);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const take = new Take(name, page);
  const started = Date.now();
  // Whatever was still moving when the clock stopped is let finish, off camera.
  for (let i = 0; i < 40; i++) await page.clock.runFor(33);
  try {
    await play(take);
  } finally {
    console.log(`record: ${name}, ${take.touch.length} frames in ${Math.round((Date.now() - started) / 1000)} s`, take.marks);
    await browser.close();
  }
  const touch = take.touch.map((f) => f && f.map(Math.round));
  return [name, { frames: touch.length, marks: take.marks, touch }] as const;
}

const wanted = process.argv.slice(2);
const taken = await Promise.all((wanted.length ? wanted : Object.keys(TAKES)).map(record));
const file = join(STUDIO, "src", "film", "takes.json");
const { default: kept } = wanted.length ? await import(file, { with: { type: "json" } }) : { default: {} };
writeFileSync(file, `${JSON.stringify({ ...kept, ...Object.fromEntries(taken) })}\n`);
