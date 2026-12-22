import { test, expect } from "@playwright/test";
import { expectNoSideScroll } from "./helpers/explorer";

const FARM = "/farm/california-27";

test("an advert in the outline opens its own page, which leads to the map", async ({ page }) => {
  await page.goto("/outline");
  await page.getByRole("link", { name: "California · Portion 27" }).click();
  await expect(page).toHaveURL(/\/farm\/california-27$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("California · Portion 27");
  await expect(page.getByText("Between 16 Nov 2026 and 16 Dec 2026")).toBeVisible();
  await expect(page.getByText("Not a promise.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See the area on the map" })).toHaveAttribute(
    "href",
    "/?at=notice:california-27&view=land",
  );
});

test("a farm nobody advertised is not found", async ({ page }) => {
  expect((await page.goto("/farm/no-such-farm"))?.status()).toBe(404);
});

test("sharing copies the address where there is no share sheet", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.goto(FARM);
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("status")).toHaveText("Link copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/farm\/california-27$/);
});

test("a farm page fits a small phone, and prints without its controls", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  // The longest name of them all.
  await page.goto("/farm/cyferkuil-group");
  await expectNoSideScroll(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("link", { name: /^Call / })).toBeVisible();
});

test("the share picture is drawn for a farm", async ({ page, request }) => {
  await page.goto(FARM);
  const src = await page.locator('meta[property="og:image"]').getAttribute("content");
  const { pathname, search } = new URL(src!);
  const image = await request.get(pathname + search);
  expect(image.headers()["content-type"]).toBe("image/png");
});
