import { expect, test, type Page } from "@playwright/test";
import { expectNoSideScroll } from "./helpers/explorer";

/** A spot in Limpopo, and what the sources would say lies round it. */
const LON = 30.2;
const LAT = -23.4;
const feature = (geometry: object, properties: object) => ({ type: "Feature", geometry, properties });
const MAPPED: Record<string, object[]> = {
  rivers: [
    feature(
      { type: "LineString", coordinates: [[LON - 0.01, LAT + 0.0108], [LON + 0.01, LAT + 0.0108]] },
      { name: "Test River", classification: "Non-Perennial" },
    ),
  ],
  dams: [],
};

/** The outside sources, stood in for: a river near by, no dam, and no answer on power. */
async function standIn(page: Page, down = false) {
  await page.route("**/api/infrastructure?*", (route) => {
    const features = MAPPED[new URL(route.request().url()).searchParams.get("layer")!];
    return down || !features
      ? route.fulfill({ status: 502, json: { error: "down" } })
      : route.fulfill({ json: { data: { type: "FeatureCollection", features }, limited: false } });
  });
}

const open = async (page: Page) => {
  await page.goto(`/?view=land&at=point:${LON},${LAT}`);
  return page.getByRole("complementary", { name: /^This spot/ });
};

test("a spot says its soil, its cover and the nearest water, each with its source", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await standIn(page);
  const fetched: string[] = [];
  page.on("request", (r) => r.url().includes("/data/spots/") && fetched.push(r.url()));
  const spot = await open(page);

  const soil = spot.locator("section", { hasText: "Soil and cover, estimated" });
  await expect(soil).toContainText(/Soil pH\d\.\d/);
  await expect(soil).toContainText(/Clay in the soil\d+%/);
  await expect(soil.locator(".source-note")).toHaveCount(2);
  expect(new Set(fetched).size, "one small tile, not the country").toBe(1);

  const near = spot.locator("section", { hasText: "Water and power nearby" });
  await expect(near).toContainText("About 1.2 km to the north");
  await expect(near).toContainText("Test River, Non-Perennial");
  await expect(near).toContainText("No dam or water body mapped within 24 km");
  await expect(near).toContainText("The source did not answer");
  await expect(near.locator(".source-note")).toHaveCount(3);
  await expectNoSideScroll(page);
});

test("when the maps do not answer, it does not say there is no water", async ({ page }) => {
  await standIn(page, true);
  const spot = await open(page);
  const near = spot.locator("section", { hasText: "Water and power nearby" });
  await expect(near).toContainText("This does not mean there are none here");
  await standIn(page);
  await near.getByRole("button", { name: "Try again" }).click();
  await expect(near).toContainText("Test River");
});
