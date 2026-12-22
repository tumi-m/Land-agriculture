import { test, expect } from "@playwright/test";
import {
  depthSlider,
  openDistrict,
  openOptions,
  openProvince,
  setSlider,
  settled,
} from "./helpers/explorer";

/**
 * M1.3 acceptance for the split Model view. The pure maths is pinned by unit
 * tests (tests/depth, tests/camera, tests/explorer); this spec proves the
 * wrapper wires it: one slider pulls apart whatever the reader is looking at,
 * presets move the camera and set `data-camera`, a district lifts into its
 * four layers, and every step can be undone with Back.
 */

test("the slider pulls apart what is being looked at, and Reassemble puts it back", async ({
  page,
}) => {
  await page.goto("/");
  await settled(page);
  const slider = depthSlider(page);

  // The country: it moves the provinces.
  await expect(slider).toHaveAccessibleName("Pull the provinces apart");
  await expect(slider).toHaveValue("0");
  await setSlider(page, "0.6");
  await expect(slider).toHaveAttribute("aria-valuetext", "60% apart");
  await expect(page).toHaveURL(/depth=0\.6/);
  await setSlider(page, "0");
  await expect(page).not.toHaveURL(/depth=/);

  // A province opens part-way by itself, and the slider moves its districts.
  await openProvince(page, "Limpopo");
  // The URL grammar writes the colon percent-encoded.
  await expect(page).toHaveURL(/at=province%3ALP/);
  await expect(slider).toHaveAccessibleName("Pull the districts apart");
  await expect(slider).not.toHaveValue("0");
  await setSlider(page, "1");
  await expect(slider).toHaveValue("1");
  await expect(page).toHaveURL(/depth=1/);

  // A district lifts into its four layers, each named beside its slab.
  await openDistrict(page, "Vhembe");
  await expect(page).toHaveURL(/at=district%3ALP/);
  await expect(slider).toHaveAccessibleName("Lift the layers apart");
  await expect(slider).not.toHaveValue("0");
  const layers = page.locator(".anatomy-slice-label");
  await expect(layers.locator("b")).toHaveText([
    "Land cover",
    "Soil",
    "Water & climate",
    "Government land",
  ]);
  for (const layer of await layers.all()) await expect(layer).toHaveCSS("opacity", "1");

  await (await openOptions(page)).getByRole("button", { name: "Reassemble" }).click();
  await expect(slider).toHaveAccessibleName("Pull the districts apart");
  await expect(slider).toHaveValue("0");
  await expect(page).not.toHaveURL(/depth=/);
});

test("camera presets move the camera and report the angle", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await expect(page.locator(".anatomy-stage")).toHaveAttribute(
    "data-camera",
    "three-quarter",
  );

  await openOptions(page);
  await page.getByRole("button", { name: "Top view" }).click();
  await expect(page.locator(".anatomy-stage")).toHaveAttribute(
    "data-camera",
    "top",
  );
  await expect(
    page.getByRole("button", { name: "Top view" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Side view" }).click();
  await expect(page.locator(".anatomy-stage")).toHaveAttribute(
    "data-camera",
    "side",
  );

  await page.getByRole("button", { name: "¾ view" }).click();
  await expect(page.locator(".anatomy-stage")).toHaveAttribute(
    "data-camera",
    "three-quarter",
  );
});

test("isolate keeps the chosen district and Show surrounding land restores it", async ({
  page,
}) => {
  await page.goto("/?at=district:LP:vhembe-district&depth=1");
  await settled(page);
  // Stable handle: the accessible name changes with the state, so the class
  // is what the two clicks share.
  const isolate = page.locator(".anatomy-isolate");
  await expect(isolate).toBeVisible();
  await expect(isolate).toHaveAttribute("aria-pressed", "false");
  await expect(isolate).toHaveText("Isolate this district");
  await isolate.click();
  await expect(isolate).toHaveAttribute("aria-pressed", "true");
  await expect(isolate).toHaveText("Show surrounding land");
  await isolate.click();
  await expect(isolate).toHaveAttribute("aria-pressed", "false");
  await expect(isolate).toHaveText("Isolate this district");
});

test("Back walks out the way you came in, and the page survives it", async ({
  page,
}) => {
  await page.goto("/");
  await settled(page);
  const start = page.url();

  // Each change of place gets its own history entry.
  await openProvince(page, "Limpopo");
  await expect(page).toHaveURL(/at=province%3ALP/);

  // The slider adjusts the same place, so it must not add an entry —
  // otherwise Back would crawl through every tick of the drag.
  await setSlider(page, "1");
  await expect(page).toHaveURL(/depth=1/);

  await openDistrict(page, "Vhembe");
  await expect(page).toHaveURL(/at=district%3ALP/);

  // One Back per place, not one per write.
  await page.goBack();
  await expect(page).toHaveURL(/at=province%3ALP/);
  await expect(page).not.toHaveURL(/at=district/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Limpopo");

  await page.goBack();
  await expect(page).toHaveURL(start);

  // Still the app, not the browser's "cannot go back" or a blank tab: this
  // is the defect the entries fix.
  await expect(page.locator(".anatomy-stage")).toHaveAttribute("data-level", "country");
  await expect(depthSlider(page)).toHaveValue("0");
});

for (const from of ["/", "/?utm_source=radio", "/?depth=0.3"])
  test(`Back from a province and a district returns to exactly ${from}`, async ({ page }) => {
    await page.goto(from);
    await settled(page);
    const start = page.url();
    await openProvince(page, "Limpopo");
    await expect(page).toHaveURL(/at=province%3ALP/);
    await openDistrict(page, "Vhembe");
    await expect(page).toHaveURL(/at=district%3ALP/);
    await page.goBack();
    await expect(page).toHaveURL(/at=province%3ALP/);
    await page.goBack();
    await expect(page.locator(".anatomy-stage")).toHaveAttribute("data-level", "country");
    // The address is written a moment after the place changes, so the check
    // waits for that write instead of passing before it.
    await page.waitForTimeout(1000);
    expect(page.url()).toBe(start);
  });

test("a slice link opens that slice's measurements, and switching slice keeps one history entry", async ({
  page,
}) => {
  await page.goto("/?at=layer:EC:alfred-nzo-district:climate");
  await settled(page);
  const card = page.locator(".dcard");
  await expect(card).toContainText("Rainfall, yearly average");
  await expect(card.locator(".dcard-sr").first()).toHaveText("782");
  await expect(card).toContainText("CHIRPS v2.0");

  const entries = await page.evaluate(() => history.length);
  await page
    .getByRole("group", { name: "Layers of this district" })
    .getByRole("button", { name: "Soil" })
    .click();
  await expect(page).toHaveURL(/at=layer%3AEC%3Aalfred-nzo-district%3Asoil/);
  await expect(card).toContainText("Soil pH, district average");
  await expect(card.locator(".dcard-sr").first()).toHaveText("6.0");
  // Another slice of the same district is the same place: no new entry.
  expect(await page.evaluate(() => history.length)).toBe(entries);
  // The name beside the slab says the same thing and opens the same card.
  const slab = page.locator(".anatomy-slice-label", { hasText: "Soil" });
  await expect(slab).toContainText("pH 6.0");
  await expect(slab).toHaveAttribute("aria-pressed", "true");
});

test("the map turns and reframes from the keyboard, and says where it is", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.locator(".anatomy-stage");
  await expect(stage).toBeVisible({ timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-camera", "three-quarter");

  const map = page.getByRole("application", { name: /Exploded 3D map/ });
  await map.focus();
  // A quarter-turn of arrows takes the camera off every preset.
  for (let i = 0; i < 3; i++) await map.press("ArrowRight");
  await expect(stage).toHaveAttribute("data-camera", "free");
  // 0 flies back to the framed view.
  await map.press("0");
  await expect(stage).toHaveAttribute("data-camera", "three-quarter");

  // Opening a province is announced for someone who cannot see it happen.
  await openProvince(page, "Limpopo");
  await expect(page.locator(".anatomy-stage [aria-live='polite']")).toHaveText(
    /Limpopo opened: \d+ districts\./,
  );
});

test("on a phone the information sheet closes when pulled down, not when nudged", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?at=layer:LP:vhembe-district:climate");
  const sheet = page.locator(".panel");
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  // Measured once the sheet has finished rising into place.
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const head = await page.locator(".panel-head").boundingBox();
  if (!head) throw new Error("sheet header has no box");
  const pull = async (distance: number) => {
    await page.mouse.move(head.x + 60, head.y + 20);
    await page.mouse.down();
    await page.mouse.move(head.x + 60, head.y + 20 + distance, { steps: 6 });
    await page.mouse.up();
  };
  await pull(40);
  await expect(sheet).toBeVisible();
  // A nudge springs back to where the sheet rests.
  await expect
    .poll(async () => (await page.locator(".panel-head").boundingBox())?.y)
    .toBeCloseTo(head.y, 0);
  await pull(180);
  await expect(sheet).toHaveCount(0);
});

test("on a phone the sheet grows and shrinks from its button, for a hand that cannot drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?at=layer:LP:vhembe-district:climate");
  const sheet = page.locator(".panel");
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  const height = async () => (await sheet.boundingBox())!.height;
  await page.getByRole("button", { name: "Make this panel taller" }).click();
  await expect.poll(height).toBeGreaterThan(600);
  await page.getByRole("button", { name: "Make this panel shorter" }).click();
  await expect.poll(height).toBeLessThan(500);
  // Closed, it hands focus to the button that opens it again.
  await page.getByRole("button", { name: "Close the layers" }).click();
  await expect(sheet).toHaveCount(0);
  const again = page.getByRole("button", { name: "Read the layers" });
  await expect(again).toBeFocused();
  await again.click();
  await expect(sheet).toBeVisible();
});

test("the note on the stage opens every source and its limits", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "All sources" }).click();
  const dialog = page.getByRole("dialog", { name: "Sources and limits" });
  await expect(dialog).toBeVisible();
  for (const said of ["ESA WorldCover", "CHIRPS v2.0", "SoilGrids 2.0", "A pin marks a district, not a farm"])
    await expect(dialog).toContainText(said);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("opening a province drapes the slices with the measured rasters, and says whose", async ({
  page,
}) => {
  const glErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /WebGL|GL_|THREE/.test(message.text()))
      glErrors.push(message.text());
  });
  await page.goto("/?at=province:KZN&depth=1");
  await expect(page.locator(".anatomy-stage[data-settled='true']")).toBeVisible({
    timeout: 20_000,
  });
  const footnote = page.locator(".anatomy-footnote");
  await expect(footnote).toContainText("ESA WorldCover 2021 v200");
  await expect(footnote).toContainText("Soil pH SoilGrids 2.0 (2020 release)");
  await expect(footnote).toContainText("CHIRPS v2.0");
  await expect(footnote).toContainText("slab thickness is not soil depth");
  expect(glErrors).toEqual([]);
});

test("a drag or a scroll that starts on a name moves the land, and chooses nothing", async ({
  page,
}) => {
  await page.goto("/");
  await settled(page);
  const name = page.locator(".anatomy-label", { hasText: "Northern Cape" });
  const middle = async () => {
    const box = (await name.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const before = await middle();
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 160, before.y, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const now = await middle();
      return Math.hypot(now.x - before.x, now.y - before.y);
    })
    .toBeGreaterThan(30);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("South Africa");

  const size = async () => (await name.boundingBox())!.x;
  await page.waitForTimeout(800);
  const still = await size();
  const at = await middle();
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => Math.abs((await size()) - still)).toBeGreaterThan(5);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("South Africa");
});
