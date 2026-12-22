import { test, expect, type Page } from "@playwright/test";
import { PROVINCES, PROVINCE_ORDER } from "../src/content/provinces";
import { METRICS, amountOf, findingOf, rankProvinces } from "../src/lib/land-metrics";
import { expectNoSideScroll } from "./helpers/explorer";
import { expectLetteringApart, expectNoOverlap } from "./helpers/overlap";

async function openCompare(page: Page) {
  await page.goto("/");
  await page
    .getByRole("group", { name: "Ways to look at the land" })
    .getByRole("button", { name: "Compare" })
    .click();
  await expect(page.getByRole("region", { name: "Provinces ranked" })).toBeVisible({
    timeout: 30_000,
  });
}

test("each figure ranks the nine provinces and says what it found", async ({ page }) => {
  await openCompare(page);
  const rows = page.locator(".compare-plate .rows > li");
  for (const metric of METRICS) {
    await page
      .getByRole("group", { name: "Figure to compare" })
      .getByRole("button", { name: metric.label })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(findingOf(metric.id));
    await expect(rows.locator(".row > b")).toHaveText(
      rankProvinces(metric.id).map((code) => PROVINCES[code].name),
    );
    // The amount itself is the text, missing ones included: never a bare bar.
    await expect(rows.locator(".row > .num")).toHaveText(
      rankProvinces(metric.id).map((code) => amountOf(code, metric.id)),
    );
  }
  await expect(page.locator(".compare-source")).toContainText("Source:");
  await expect(rows).toHaveCount(PROVINCE_ORDER.length);
});

test("choosing a province shows its figures and opens it in the model", async ({ page }) => {
  await openCompare(page);
  const limpopo = page.locator(".compare-plate .row", { hasText: "Limpopo" });
  await limpopo.click();
  await expect(limpopo).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/at=province%3ALP/);
  await page.getByRole("button", { name: "Open Limpopo in the model" }).click();
  await expect(page.locator(".anatomy-stage")).toHaveAttribute("data-level", "province");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Limpopo");
});

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [768, 1024],
  [1440, 900],
])
  test(`compare fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openCompare(page);
    await expectNoSideScroll(page);
    await expectNoOverlap(page, "[data-chrome]");
    // The map is a second way in for a pointer; its provinces are pressed, not its names.
    await expectLetteringApart(page, ".compare-name", false);
  });
