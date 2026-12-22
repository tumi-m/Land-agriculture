import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PAGE } from "../src/design/ramps";

test("the page colours used in films and share cards are the page's own tokens", () => {
  const css = readFileSync("src/styles/tokens.css", "utf8");
  for (const [name, hex] of Object.entries(PAGE)) {
    const token = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    // The first one in the file is the daytime value.
    const found = css.match(new RegExp(`--${token}: (\\d+) (\\d+) (\\d+);`));
    assert.ok(found, `--${token} is in tokens.css`);
    const wanted = "#" + found.slice(1).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
    assert.equal(hex, wanted, name);
  }
});
