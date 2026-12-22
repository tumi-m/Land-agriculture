import { expect, test, type Page } from "@playwright/test";
import { expectNoSideScroll, settled } from "./helpers/explorer";

const panel = (page: Page) => page.locator("#place-panel");
const next = (page: Page) => page.getByRole("button", { name: "Next stop" });
const place = (page: Page) => page.getByRole("heading", { level: 1 });

test("a story walks the land to its end, on a phone", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Follow a story" }).click();
  await page.getByRole("button", { name: /What the rain decides/ }).click();

  const places = ["South Africa", "King Cetshwayo", "King Cetshwayo", "Fezile Dabi", "ZF Mgcawu", "Namakwa", "South Africa"];
  // Measured once the sheet has finished rising.
  await expect(page.locator(".story")).toBeVisible();
  await page.locator(".story").evaluate((sheet) => Promise.all(sheet.getAnimations().map((a) => a.finished)));
  const spot = await next(page).boundingBox();
  for (const [i, name] of places.entries()) {
    await expect(panel(page)).toContainText(`Stop ${i + 1} of ${places.length}`);
    await expect(place(page)).toHaveText(name);
    await expect(panel(page).locator(".source-note")).toHaveCount(1);
    await expectNoSideScroll(page);
    if (i === places.length - 1) break;
    // The way on stays under the thumb.
    expect((await next(page).boundingBox())?.y).toBeCloseTo(spot!.y, 0);
    await next(page).click();
  }
  await page.getByRole("button", { name: "More stories" }).click();
  await expect(panel(page)).toContainText("Where the 2020 hectares went");
});

test("a link opens a story at its stop, and Back walks it backwards", async ({ page }) => {
  await page.goto("/?story=rain:4");
  await settled(page);
  await expect(place(page)).toHaveText("Fezile Dabi");
  await expect(panel(page)).toContainText("Stop 4 of 7");
  await page.waitForURL(/at=layer/);
  await next(page).click();
  await expect(place(page)).toHaveText("ZF Mgcawu");
  await page.waitForURL(/story=rain%3A5/);
  await page.goBack();
  await expect(place(page)).toHaveText("Fezile Dabi");
  await expect(panel(page)).toContainText("Stop 4 of 7");
});

test("going somewhere else ends the story, and so does Escape", async ({ page }) => {
  await page.goto("/?story=rain:2");
  await settled(page);
  await page.getByRole("navigation", { name: "Where you are" }).getByRole("button", { name: "KwaZulu-Natal" }).click();
  await expect(place(page)).toHaveText("KwaZulu-Natal");
  await expect(page.locator(".story")).toHaveCount(0);
  await expect(page).not.toHaveURL(/story=/);

  await page.goto("/?story=northern-cape");
  await settled(page);
  await expect(panel(page)).toContainText("Stop 1 of");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(place(page), "the land stays where it was").toHaveText("Northern Cape");
});

test("a story nobody wrote is ignored", async ({ page }) => {
  await page.goto("/?story=nonsense:3");
  await settled(page);
  await expect(page.locator(".story")).toHaveCount(0);
  await expect(page).not.toHaveURL(/story=/);
});
