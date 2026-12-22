import { expect, type Locator, type Page } from "@playwright/test";

/** The model once its opening shot has landed, so labels have stopped moving. */
export async function settled(page: Page): Promise<Locator> {
  const stage = page.locator(".anatomy-stage[data-settled='true']");
  await expect(stage).toBeVisible({ timeout: 30_000 });
  return stage;
}

/** The dock's one slider; its name says what it pulls apart. */
export const depthSlider = (page: Page) => page.locator(".anatomy-slider input[type='range']");

/**
 * Drives the slider the way a person does. React tracks the value through its
 * own setter, so the native one is used to make the change stick.
 */
export async function setSlider(page: Page, value: string) {
  await depthSlider(page).evaluate((input, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/** Opens a province by the name lettered on it. */
export async function openProvince(page: Page, name: string) {
  await page.locator(".anatomy-label", { hasText: name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

/** Opens a district by the name lettered on it. */
export async function openDistrict(page: Page, name: string) {
  await page.locator(".anatomy-label", { hasText: name }).click();
  await expect(page.locator(".anatomy-stage")).toHaveAttribute("data-level", "district");
}

/** The model's less-used controls, behind one button. */
export async function openOptions(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "View options" }).click();
  const options = page.locator("#view-options");
  await expect(options).toBeVisible();
  return options;
}

/** At this width the page must never scroll sideways. */
export async function expectNoSideScroll(page: Page) {
  const [content, width] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(content, "the page scrolls sideways").toBeLessThanOrEqual(width);
}
