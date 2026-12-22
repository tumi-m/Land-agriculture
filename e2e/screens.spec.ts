import { test, expect } from "@playwright/test";
import { settled } from "./helpers/explorer";

const VIEWS = [
  { name: "phone-light", width: 390, height: 844, scheme: "light" },
  { name: "phone-dark", width: 390, height: 844, scheme: "dark" },
  { name: "desktop-light", width: 1440, height: 900, scheme: "light" },
  { name: "desktop-dark", width: 1440, height: 900, scheme: "dark" },
] as const;

for (const view of VIEWS) {
  test(`the explorer matches its ${view.name} baseline`, async ({ page }) => {
    await page.setViewportSize({ width: view.width, height: view.height });
    // Reduced motion puts every entrance straight into its final state —
    // the WebGL one too, which `animations: "disabled"` cannot reach — so
    // the baseline is the settled page, not wherever a timer caught it.
    await page.emulateMedia({
      colorScheme: view.scheme,
      reducedMotion: "reduce",
    });
    await page.goto("/");
    // The model in its place with its names on, however slow the machine:
    // before that the page still shows the photograph.
    await settled(page);
    await page.waitForTimeout(600);
    // WebGL under swiftshader varies slightly between runs, so a small
    // pixel ratio is tolerated. Intentional visual changes are accepted
    // with `npm run shots:update`.
    await expect(page).toHaveScreenshot(`${view.name}.png`, {
      animations: "disabled",
      maxDiffPixelRatio: 0.02,
      timeout: 20_000,
    });
  });
}