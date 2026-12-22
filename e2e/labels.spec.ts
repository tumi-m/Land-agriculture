import { test, expect } from "@playwright/test";
import { openProvince, setSlider, settled } from "./helpers/explorer";
import { expectLetteringApart } from "./helpers/overlap";

/**
 * M1.4. Before this, the country view stacked Limpopo, North West,
 * Mpumalanga, Northern Cape, Western Cape and Natal on top of each other,
 * each carrying a notice count, so the names could not be read and several
 * could not be tapped. Labels that lose a collision become dots; they stay
 * tappable and keep their name for a screen reader.
 */

const DEPTHS = ["0", "0.33", "0.66", "1"];

for (const width of [390, 1440]) {
  test(`no two readable labels overlap at ${width}px, at every depth`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/");
    await settled(page);

    const everyDepth = async () => {
      for (const depth of DEPTHS) {
        await setSlider(page, depth);
        await page.waitForTimeout(800);
        // Something has to be readable, or nothing overlapping proves nothing.
        expect(await page.locator(".anatomy-label:not(.is-dot)").count()).toBeGreaterThan(2);
        await expectLetteringApart(page, ".anatomy-label:not(.is-dot)");
      }
    };
    // Country scale first: nine provinces, the case that was unreadable.
    await everyDepth();
    await setSlider(page, "0");
    await page.waitForTimeout(800);
    await openProvince(page, "Limpopo");
    await everyDepth();
  });
}

test("an overflow label stays a control, with its name intact", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // KwaZulu-Natal has eleven districts and a phone draws ten names at most,
  // so there is always one to check.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?at=province:KZN");
  await settled(page);
  await page.waitForTimeout(900);

  const dots = page.locator(".anatomy-label.is-dot");
  await expect(dots).not.toHaveCount(0);
  for (const dot of await dots.all()) {
    // Still reachable, still named: a dot is the piece's control, not a
    // decoration, and a screen reader must still hear the place.
    await expect(dot).toBeEnabled();
    await expect(dot).toHaveAccessibleName(/\w/);
    const box = await dot.boundingBox();
    expect(box?.width ?? 0, "a dot must stay a 44px touch target").toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  const place = (await dots.first().textContent())!;
  await dots.first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(place);
});
