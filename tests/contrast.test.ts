import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/** Every ink the stylesheets put on every ground, by day and by night. */
const TEXT: [ground: string, inks: string[]][] = [
  ["paper", ["ink", "muted", "faint", "accent", "accent-deep", "state", "good", "critical", "warn"]],
  ["raised", ["ink", "muted", "faint", "accent", "state"]],
  ["accent-soft", ["ink", "muted", "accent"]],
  ["state-soft", ["ink", "muted", "state"]],
  ["care", ["care-ink"]],
  ["sea", ["ink", "sea-ink"]],
  ["ink", ["paper"]],
  ["accent", ["paper"]],
  ["land-halo", ["land-ink", "land-state"]],
];
/** Marks that carry meaning without words need 3 to 1. */
const MARKS: [ground: string, inks: string[]][] = [
  ["paper", ["state", "accent"]],
  ["sea", ["ink"]],
];

type Colour = [number, number, number];

function tokens(css: string, block: RegExp): Map<string, Colour> {
  const body = css.match(block)?.[1] ?? "";
  return new Map(
    [...body.matchAll(/--([a-z0-9-]+): (\d+) (\d+) (\d+);/g)].map((m) => [
      m[1],
      [Number(m[2]), Number(m[3]), Number(m[4])],
    ]),
  );
}

const css = readFileSync("src/styles/tokens.css", "utf8");
const day = tokens(css, /^:root \{([\s\S]*?)^\}/m);
// Night only says what it changes.
const night = new Map([...day, ...tokens(css, /^\.dark \{([\s\S]*?)^\}/m)]);

function light(colour: Colour): number {
  const [r, g, b] = colour.map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Colour, b: Colour): number {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

for (const [when, set] of [
  ["day", day],
  ["night", night],
] as const)
  for (const [what, pairs, least] of [
    ["text", TEXT, 4.5],
    ["marks", MARKS, 3],
  ] as const)
    test(`${what} by ${when} stands out from what it is on`, () => {
      const short: string[] = [];
      for (const [ground, inks] of pairs)
        for (const ink of inks) {
          const [a, b] = [set.get(ink), set.get(ground)];
          assert.ok(a && b, `--${ink} and --${ground} are in tokens.css`);
          const ratio = contrast(a, b);
          if (ratio < least) short.push(`${ink} on ${ground}: ${ratio.toFixed(2)}`);
        }
      assert.deepEqual(short, []);
    });
