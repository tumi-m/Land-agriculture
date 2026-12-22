import assert from "node:assert/strict";
import { test } from "node:test";
import { NC_COUNTS, STORIES } from "../src/content/stories";
import { decodeAt, encodeAt, isNavigation, mergeUrlSearch, readUrlState, type UrlFields } from "../src/state/url";

const stops = STORIES.flatMap((s) => s.stops.map((stop, i) => ({ ...stop, where: `${s.id} stop ${i + 1}` })));

test("every stop is a place the model can go to", () => {
  for (const { at, where } of stops) {
    if (at.kind === "country") continue;
    assert.ok(["province", "layer"].includes(at.kind), where);
    assert.deepEqual(decodeAt(encodeAt(at)), at, where);
  }
});

test("every stop says something, and whose word it is and when", () => {
  for (const { title, say, source, figure, bars, where } of stops) {
    assert.ok(title && say && source.source && source.date, where);
    const words = [title, say, figure?.value, figure?.label, source.source, source.date, ...(bars ?? []).map((b) => b.shown)].join(" ");
    assert.doesNotMatch(words, /undefined|NaN|null|\[object/, where);
    for (const bar of bars ?? []) assert.ok(bar.value > 0, `${where}: ${bar.name}`);
  }
});

test("a stop about one place marks it among the bars, and only it", () => {
  for (const { at, bars, where } of stops)
    if (bars) assert.ok(bars.filter((b) => b.here).length <= (at.kind === "country" ? 0 : 1), where);
});

test("the Northern Cape's district counts and its total agree", () => {
  const bars = STORIES.find((s) => s.id === "northern-cape")!.stops[0].bars!;
  const sum = bars.reduce((n, b) => n + b.value, 0);
  assert.equal(sum - NC_COUNTS.spanning + NC_COUNTS.unplaced, NC_COUNTS.total);
});

const here: UrlFields = { at: { kind: "country" }, view: "model", metric: "advertised" };

test("a story and its stop travel in the link, on the model only", () => {
  const story = { id: "rain", step: 2 };
  const search = mergeUrlSearch("?utm=x", { ...here, story });
  assert.deepEqual(readUrlState(search).story, story);
  assert.equal(mergeUrlSearch(search, here), "?utm=x");
  assert.equal(mergeUrlSearch("", { ...here, view: "land", story }), "?view=land");
  assert.deepEqual(readUrlState("?story=rain").story, { id: "rain", step: 0 });
  for (const bad of ["", "rain:0", "rain:x", "Rain", "rain:100", "../x"])
    assert.equal(readUrlState(`?story=${bad}`).story, null, bad);
});

test("Back leaves a story that was started where the reader stood", () => {
  const at0 = { ...here, story: { id: "rain", step: 0 } };
  assert.ok(isNavigation(here, at0));
  assert.ok(!isNavigation(at0, { ...here, story: { id: "rain", step: 1 } }));
});
