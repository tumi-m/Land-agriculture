import { test, expect, type Page } from "@playwright/test";
import { expectNoSideScroll, openOptions, settled } from "./helpers/explorer";
import { expectNoOverlap } from "./helpers/overlap";

/**
 * The chrome gate, from AGENTS.md: on a phone no more than five controls
 * float over the stage ([data-overlay]), and at any size nothing that holds a
 * place on the screen ([data-chrome]) may touch anything else that does.
 */
const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

/** The model at each of its three levels, with whatever panel that opens. */
const PLACES = [
  { name: "the country", path: "/" },
  { name: "a province", path: "/?at=province:LP" },
  { name: "a district", path: "/?at=layer:LP:vhembe-district:climate" },
];

async function atRest(page: Page) {
  // A panel is measured where it stops, not on its way in.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );
}

async function expectClear(page: Page, width: number) {
  await atRest(page);
  expect(await page.locator("[data-chrome]:visible").count()).toBeGreaterThan(1);
  await expectNoOverlap(page, "[data-chrome]");
  await expectNoSideScroll(page);
  if (width <= 390)
    expect(await page.locator("[data-overlay]:visible").count()).toBeLessThanOrEqual(5);
}

for (const { width, height } of SIZES) {
  test(`model chrome stays apart at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    for (const place of PLACES)
      await test.step(place.name, async () => {
        await page.goto(place.path);
        await settled(page);
        await expectClear(page, width);
      });
    for (const place of PLACES)
      await test.step(`${place.name}, with the view options open`, async () => {
        await page.goto(place.path);
        await settled(page);
        // On a small screen the sheet takes the dock's place until it is closed.
        if (!(await page.locator(".stage-dock").isVisible()))
          await page.locator(".panel").getByRole("button", { name: /^Close/ }).click();
        const options = await openOptions(page);
        await expectClear(page, width);
        // The options are part of the dock, so they are checked by name: they
        // may cover the land, never the bar or an open panel.
        await expectNoOverlap(page, ".site-header, #view-options, .panel");
        const box = (await options.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      });
  });
}
