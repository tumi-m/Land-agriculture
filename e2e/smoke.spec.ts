import { test, expect } from "@playwright/test";
import { openProvince, settled } from "./helpers/explorer";

test("the explorer loads and the model or its fallback appears", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("canvas, .stage-state").first()).toBeVisible({
    timeout: 20_000,
  });
});

test("choosing Limpopo puts the province in the URL", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await openProvince(page, "Limpopo");
  await expect(page).toHaveURL(/at=province/);
});
