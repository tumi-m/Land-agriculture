import { Page, expect } from "@playwright/test";

/**
 * Fails, naming both elements, if any two visible matches for the selector
 * intersect by more than the tolerance (px).
 */
export async function expectNoOverlap(page: Page, selector: string, tolerance = 2) {
  const failures: string[] = await page.evaluate(
    ({ sel, tol }: { sel: string; tol: number }) => {
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(sel),
      ).filter((el) => {
        const style = getComputedStyle(el);
        return (
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          // A fully transparent element cannot overlap anything visually.
          // The model parks its unused labels at opacity 0 rather than
          // unmounting them, and counting those was reporting collisions
          // nobody could see.
          Number(style.opacity) > 0 &&
          el.getBoundingClientRect().width > 0 &&
          el.getBoundingClientRect().height > 0
        );
      });
      const boxes = nodes.map((el) => ({
        name: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${
          el.className && typeof el.className === "string"
            ? `.${el.className.split(" ").slice(0, 2).join(".")}`
            : ""
        }`,
        rect: el.getBoundingClientRect(),
      }));
      const problems: string[] = [];
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].rect;
          const b = boxes[j].rect;
          const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > tol && y > tol) {
            problems.push(`${boxes[i].name} overlaps ${boxes[j].name}`);
          }
        }
      }
      return problems;
    },
    { sel: selector, tol: tolerance },
  );
  expect(failures, `overlapping elements: ${failures.join("; ")}`).toEqual([]);
}

/**
 * Fails, naming both, if the lettering of any two visible matches touches, or
 * if a name cannot be pressed at its own middle.
 *
 * Names on a map carry an invisible 44 px target, and those may lie over one
 * another; what may not is the ink. A line box is taller than its letters, so
 * the letters themselves are measured, from the font.
 */
export async function expectLetteringApart(page: Page, selector: string, pressable = true) {
  const failures = await page.evaluate(
    ({ sel, press }: { sel: string; press: boolean }) => {
      const pen = document.createElement("canvas").getContext("2d")!;
      const names = Array.from(document.querySelectorAll<HTMLElement>(sel)).filter((el) =>
        el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      );
      const lettered = names.map((el) => {
        const ink: { left: number; right: number; top: number; bottom: number }[] = [];
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
          const words = node.textContent ?? "";
          if (!words.trim()) continue;
          const style = getComputedStyle(node.parentElement!);
          pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const m = pen.measureText(words);
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const line of range.getClientRects()) {
            const baseline = line.top + m.fontBoundingBoxAscent;
            ink.push({
              left: line.left,
              right: line.right,
              top: baseline - m.actualBoundingBoxAscent,
              bottom: baseline + m.actualBoundingBoxDescent,
            });
          }
        }
        return { el, name: el.textContent ?? "", ink };
      });
      const problems: string[] = [];
      lettered.forEach((a, i) => {
        if (!a.ink.length) problems.push(`"${a.name}" has no lettering to measure`);
        for (const b of lettered.slice(i + 1))
          if (
            a.ink.some((p) =>
              b.ink.some(
                (q) =>
                  p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top,
              ),
            )
          )
            problems.push(`"${a.name}" touches "${b.name}"`);
        if (!press || !a.ink.length) return;
        const { left, right, top, bottom } = a.ink[0];
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
        if (!hit || !a.el.contains(hit))
          problems.push(`"${a.name}" is covered at its middle by ${hit?.textContent?.slice(0, 40)}`);
      });
      return problems;
    },
    { sel: selector, press: pressable },
  );
  expect(failures, failures.join("; ")).toEqual([]);
}
