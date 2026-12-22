import { test, expect } from "@playwright/test";
import { expectNoSideScroll } from "./helpers/explorer";

test("the route finder answers from four questions and starts again", async ({ page }) => {
  // The explorer's "Find my route" carries the province being read.
  await page.goto("/guide?province=LP#route");
  const answer = page.locator("#my-route");
  const ask = page.locator(".route-questions");
  await expect(ask.getByRole("button", { name: "Limpopo", pressed: true })).toBeVisible();
  await expect(page.getByText("1 of 4 answered")).toBeVisible();
  await ask.getByRole("button", { name: /^A commercial operation/ }).click();
  await ask.getByRole("button", { name: /^In my own name/ }).click();
  await ask.getByRole("button", { name: "None of these" }).click();
  await expect(page.getByText("4 of 4 answered")).toBeVisible();
  // The office that takes the form is the chosen province's own.
  await expect(answer).toContainText("61 Biccard Street");
  await expect(answer).not.toContainText("Your route appears here");
  await ask.getByRole("button", { name: "Start again" }).click();
  await expect(answer).toContainText("Your route appears here");
});

test("every section the site links to is there, under a heading", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const id of ["route", "applying", "money", "history", "reality", "offices"])
    await expect(page.locator(`#${id}`).getByRole("heading", { level: 2 })).toHaveCount(1);
});

for (const path of ["/guide", "/outline", "/verify"])
  test(`${path} does not scroll sideways on a small phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoSideScroll(page);
  });
