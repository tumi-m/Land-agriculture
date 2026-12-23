import { test, expect } from "@playwright/test";

test("the guide shows the launch film without downloading it, with its words beside it", async ({ page, request }) => {
  const fetched: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/media/launch")) fetched.push(r.url());
  });
  await page.goto("/guide");
  const film = page.locator("video.film-tour-video");
  // It opens the guide: on the first screen, before anything has to be read.
  await expect(film).toBeInViewport();
  await expect(film).toHaveAttribute("preload", "none");
  await expect(film).toHaveAttribute("poster", "/media/launch-poster.jpg");
  // Only the poster loads with the page; the film waits to be played.
  await page.waitForLoadState("networkidle");
  expect(fetched.filter((u) => !u.endsWith(".jpg"))).toEqual([]);

  for (const [path, type] of [
    ["/media/launch.webm", /^video\/webm$/],
    ["/media/launch-720p.mp4", /^video\/mp4$/],
    ["/media/launch-poster.jpg", /^image\/jpeg$/],
  ] as const) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toMatch(type);
  }

  // Everything the film says, as text, each figure with its source.
  const beats = page.locator("#film-tour-summary > li");
  await page.getByText("Read what it says").click();
  await expect(beats).toHaveCount(5);
  await expect(beats.nth(0)).toContainText(/\d+ provinces and \d+ districts/);
  await expect(beats.nth(1)).toContainText(/opens into its layers: .*pH \d.*\d+ mm of rain a year/);
  await expect(beats.nth(2)).toContainText(/\d+ of \d+ reviewed lease notices/);
  await expect(beats.nth(2)).toContainText("Pins mark districts, not farms.");
  await expect(beats.nth(3)).toContainText(/4 questions find a route.*R1 per year/);
  await expect(beats.nth(4)).toContainText(/About \d+ days/);
  for (let i = 0; i < 5; i++) await expect(beats.nth(i).locator(".source-note")).toBeVisible();
});

test("the film plays from the first screen of the site, and closing it stops it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Watch the film" }).click();
  const film = page.getByRole("dialog").locator("video");
  await expect(film).toBeInViewport({ ratio: 1 });
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(page.getByRole("link", { name: "Find my route to a lease" })).toHaveAttribute("href", "/guide#route");
  await page.keyboard.press("Escape");
  await expect(film).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Watch the film" })).toBeFocused();
});
