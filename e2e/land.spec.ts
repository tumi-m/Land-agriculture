import { test, expect, type Page } from "@playwright/test";
import { expectNoSideScroll } from "./helpers/explorer";
import { findLiveMap, waitForVectorFeatures } from "./helpers/map";
import { expectNoOverlap } from "./helpers/overlap";

/**
 * The Land view must actually draw its vector layers.
 *
 * A missing MapLibre worker (the bundler rewrites the `import.meta.url` the
 * library uses to find it) leaves every GeoJSON source pending forever with no
 * console error: the raster basemap and the province pins still appear, so the
 * view looks alive while provinces, districts and notice parcels are silently
 * absent. These tests pin the sources themselves, not the screenshot.
 */

test("every vector source in the Land view parses", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // The retired name of this view, as old links carry it.
  await page.goto("/?view=atlas");
  await page
    .locator(".terrain-canvas canvas")
    .waitFor({ state: "visible", timeout: 30_000 });
  expect(await findLiveMap(page)).toBe(true);

  const counts = await waitForVectorFeatures(
    page,
    ["provinces", "districts", "rivers", "notice-parcels"],
    // Rivers and notice parcels sit off the default country view, so only the
    // boundary sources can be asked for viewport tiles. All four must parse.
    ["provinces", "districts"],
  );
  for (const source of ["provinces", "districts"]) {
    expect(counts[source], `${source} parsed no features`).toBeGreaterThan(0);
  }
});

test("the district fills render inside a chosen province", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?view=land&at=province:LP");
  await page
    .locator(".terrain-canvas canvas")
    .waitFor({ state: "visible", timeout: 30_000 });
  expect(await findLiveMap(page)).toBe(true);
  await waitForVectorFeatures(page, ["provinces", "districts"]);

  // Framed on the province: closer than the country, and no longer moving.
  await page.waitForFunction(() => {
    const map = (window as unknown as { __liveMap?: unknown }).__liveMap as {
      getZoom: () => number;
      isMoving: () => boolean;
    };
    return map.getZoom() > 5.5 && !map.isMoving();
  });

  const rendered = await page.evaluate(() => {
    const map = (window as unknown as { __liveMap?: unknown }).__liveMap as {
      queryRenderedFeatures: (
        box: [[number, number], [number, number]],
        options: { layers: string[] },
      ) => unknown[];
    };
    return {
      districts: map.queryRenderedFeatures(
        [
          [300, 200],
          [1400, 800],
        ],
        { layers: ["district-fill"] },
      ).length,
    };
  });
  expect(rendered.districts, "district fills did not render").toBeGreaterThan(0);
});

/**
 * Land-view behaviour: the controls a phone gets, what a tap does in each of
 * its two modes, and how a failed basemap tile presents itself.
 */

/**
 * The at= selection kind, decoded. The address bar percent-encodes the colon,
 * so matching the raw URL string would be a test of encoding, not behaviour.
 */
async function atKind(page: Page) {
  return page.evaluate(
    () =>
      new URLSearchParams(window.location.search).get("at")?.split(":")[0] ??
      null,
  );
}

/** The map once its boundaries are in and its controls answer. */
async function openLand(page: Page, path: string) {
  await page.goto(path);
  await page.locator(".terrain-canvas canvas").waitFor({ state: "visible", timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reset regional view" })).toBeEnabled({
    timeout: 60_000,
  });
  expect(await findLiveMap(page)).toBe(true);
}

test("the Land view exposes its controls on a phone", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openLand(page, "/?view=land&at=province:LP");

  // Named controls a person can actually operate.
  for (const name of [
    "Zoom in",
    "Zoom out",
    "Rotate left",
    "Rotate right",
    "Reset regional view",
    "Map layers",
  ])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  // The 2D/3D switch is labelled by its own text, not an aria-label.
  await expect(page.getByRole("button", { name: "2D", exact: true })).toBeVisible();
  const taps = page.getByRole("group", { name: "What a tap on the land does" });
  await expect(taps.getByRole("button", { name: "Read a spot" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".terrain-detail-status")).toBeVisible();
  await expect(page.locator(".map-margin")).toContainText("Pins mark districts, not farms.");

  // The aerial photographs are a layer, with the rest of the layers.
  await page.getByRole("button", { name: "Map layers", exact: true }).click();
  const layers = page.getByRole("complementary", { name: "Map layers" });
  await expect(layers.getByRole("button", { name: "Aerial close-up" })).toBeVisible();
  await expect(layers).toContainText("Copernicus Sentinel, 2016–17");
  await page.keyboard.press("Escape");
  await expect(layers).toHaveCount(0);
});

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
])
  test(`land chrome stays apart at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    for (const path of [
      "/?view=land",
      "/?view=land&at=district:LP:vhembe-district",
      "/?view=land&at=notice:california-27",
    ])
      await test.step(path, async () => {
        await openLand(page, path);
        await expectNoOverlap(page, "[data-chrome]");
        await expectNoSideScroll(page);
        if (width <= 390)
          expect(await page.locator("[data-overlay]:visible").count()).toBeLessThanOrEqual(5);
      });
  });

/**
 * A spot where the canvas is the topmost element and `layer` lies under it.
 * Names and pins are buttons over the map and would swallow a centre tap.
 */
async function bareLand(page: Page, layer: string) {
  // Asked until there is an answer: the map may still be on its way there.
  const found = await page.waitForFunction((id) => {
    const map = (window as unknown as { __liveMap: unknown }).__liveMap as {
      queryRenderedFeatures: (
        point: [number, number],
        options: { layers: string[] },
      ) => { properties: { id?: string } }[];
      isMoving: () => boolean;
    };
    if (map.isMoving()) return null;
    const canvas = document.querySelector(".terrain-canvas canvas")!.getBoundingClientRect();
    for (let x = 440; x < innerWidth - 80; x += 40) {
      for (let y = 120; y < innerHeight - 120; y += 40) {
        if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") continue;
        const [hit] = map.queryRenderedFeatures([x - canvas.left, y - canvas.top], {
          layers: [id],
        });
        if (hit) return { x, y, id: hit.properties.id };
      }
    }
    return null;
  }, layer);
  return (await found.jsonValue())!;
}

test("country-scale tap inspects a point, not a district", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLand(page, "/?view=land");
  await waitForVectorFeatures(page, ["provinces"]);

  // Reading a spot is what a tap does until told otherwise.
  const target = await bareLand(page, "province-fill");
  await page.mouse.click(target.x, target.y);

  // The point dossier opens, and the tap is the selection: the link carries
  // the point so the same spot reopens for whoever it is sent to.
  await expect(page.locator(".map-selection-chip")).toContainText(
    "Selected point",
  );
  await expect(page.getByRole("complementary", { name: /^This spot/ })).toBeVisible();
  await expect
    .poll(() => atKind(page), { timeout: 10_000 })
    .toBe("point");
  const at = await page.evaluate(
    () => new URLSearchParams(window.location.search).get("at") ?? "",
  );
  expect(at, "the point link carries its coordinates").toMatch(
    /^point:-?\d+\.\d+,-?\d+\.\d+$/,
  );
});

test("a district tap inside a province selects the district", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLand(page, "/?view=land&at=province:LP");
  await waitForVectorFeatures(page, ["provinces", "districts"]);

  await page.getByRole("button", { name: "Choose a district" }).click();

  const target = await bareLand(page, "district-fill");
  await page.mouse.click(target.x, target.y);

  await expect(page).toHaveURL(new RegExp(`at=district%3ALP%3A${target.id}`));
  await expect(page.locator(".map-selection-chip")).toContainText(
    "Region selected",
  );
});

test("measuring takes the taps, reads the slope and gives the land back", async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLand(page, "/?view=land&at=province:LP");
  await waitForVectorFeatures(page, ["provinces", "districts"]);
  await page.getByRole("button", { name: "Measure", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Measure" });
  await expect(panel).toContainText("Tap where the line starts.");

  for (const [x, y] of [
    [560, 420],
    [760, 380],
    [800, 560],
  ])
    await page.mouse.click(x, y);
  await expect(panel.locator(".measure-figure")).toHaveText(/^\d[\d\u202f.]* km$/);
  // A tap on the land is a point of the line, not a new place.
  expect(await atKind(page)).toBe("province");

  // Walking the line says how far along and how high.
  const walk = panel.getByRole("slider", { name: "Walk along the line" });
  await expect(walk).toBeVisible({ timeout: 30_000 });
  await walk.focus();
  await page.keyboard.press("ArrowRight");
  await expect(walk).toHaveAttribute("aria-valuetext", /along, [\d\u202f]+ m high$/);

  // The same points as a field hold an area, and fewer than three do not.
  await panel.getByRole("button", { name: "A field" }).click();
  await expect(panel.locator(".measure-figure")).toHaveText(/ ha$/);
  await panel.getByRole("button", { name: "Take back a point" }).click();
  await expect(panel.locator(".measure-figure")).toHaveCount(0);

  // The keyboard adds a point without a pointer.
  await panel.getByRole("button", { name: "Add the middle of the map" }).press("Enter");
  await expect(panel.locator(".measure-figure")).toHaveText(/ ha$/);

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  expect(await atKind(page)).toBe("province");
});

test("a basemap that fails mid-session says so and keeps the land", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLand(page, "/?view=land");
  await waitForVectorFeatures(page, ["provinces"]);

  // Let the first load finish, then take the imagery away and move somewhere
  // that needs fresh tiles. Blocking from the very first request is the
  // deadlock recorded in the defect note below and is deliberately not pinned.
  await page.route("**/s2cloudless_3857/**", (route) => route.abort());
  await page.route("**/terrain_3857/**", (route) => route.abort());
  await page.evaluate(() => {
    const map = (window as unknown as { __liveMap: unknown }).__liveMap as {
      flyTo: (options: Record<string, unknown>) => void;
    };
    map.flyTo({ center: [19, -34], zoom: 12, duration: 0 });
  });

  const notice = page.locator(".terrain-notice");
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await expect(notice).toContainText(
    /imagery could not load|relief may be incomplete/,
  );

  // The land itself still draws: a failed basemap is not a failed map.
  const counts = await waitForVectorFeatures(
    page,
    ["provinces", "districts"],
    ["provinces", "districts"],
  );
  expect(counts.provinces).toBeGreaterThan(0);
});

test("imagery that fails from the first request still leaves a usable map", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Blocked before the first request: the case that used to deadlock the view.
  await page.route("**/s2cloudless_3857/**", (route) => route.abort());
  await page.route("**/terrain_3857/**", (route) => route.abort());
  await page.goto("/?view=land");
  await page
    .locator(".terrain-canvas canvas")
    .waitFor({ state: "visible", timeout: 30_000 });
  expect(await findLiveMap(page)).toBe(true);

  // MapLibre's load event never comes without imagery, so the setup runs on
  // its watchdog instead: the cover lifts and the land layers are added.
  await expect(page.locator(".terrain-loading")).toBeHidden({
    timeout: 60_000,
  });
  const counts = await waitForVectorFeatures(
    page,
    ["provinces", "districts"],
    ["provinces", "districts"],
  );
  expect(counts.provinces, "provinces parsed no features").toBeGreaterThan(0);

  // And it says what went wrong rather than pretending the imagery is coming.
  const notice = page.locator(".terrain-notice");
  await expect(notice).toBeVisible({ timeout: 30_000 });
  await expect(notice).toContainText(
    /imagery could not load|relief may be incomplete|loading slowly/,
  );
});

/*
 * The two defects measured on 15 September 2026 are fixed and pinned above:
 *
 * 1. A country-scale tap now sets the point selection, so the link carries
 *    `at=point:lng,lat` ("country-scale tap inspects a point").
 * 2. Imagery blocked from the first request no longer deadlocks the view: the
 *    setup runs on a watchdog when MapLibre's load event cannot fire, so the
 *    boundaries, notices and controls arrive without it ("imagery that fails
 *    from the first request").
 *
 * Still open, and owned by M3: the model-to-land hand-off, and moving the
 * InfrastructureOverlay layers into the registry.
 */

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
])
  test(`a link to a farm keeps it in view once the heights load, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/?at=notice:california-27&view=land");
    const pin = page.locator(".maplibregl-marker", { hasText: "California" });
    const y = async () => (await pin.boundingBox())?.y ?? 0;
    await expect(pin).toBeVisible();
    const framed = await y();
    // The land rises as its heights arrive, and used to carry the farm off the top.
    await page.waitForTimeout(9000);
    expect(Math.abs((await y()) - framed)).toBeLessThan(height * 0.05);
  });
