import assert from "node:assert/strict";
import { test } from "node:test";
import { FARM_NOTICES } from "../src/content/farm-notices";
import { TOTAL_DAYS } from "../src/content/process";
import { decisionRange, stageDates } from "../src/lib/decision";
import { districtsOf, farmMap, placedNote } from "../src/lib/farm-place";
import { parcelFor } from "../src/lib/cadastre";
import { sastDate } from "../src/lib/format";

const CLOSES = "2026-09-21T16:00:00+02:00";

test("each stage is counted on from the closing day", () => {
  assert.deepEqual(
    stageDates(CLOSES).map((s) => sastDate(s.ends)),
    ["21 Sep 2026", "5 Oct 2026", "26 Oct 2026", "16 Nov 2026", "16 Dec 2026"],
  );
});

test("the range runs from the national decision to the signed lease", () => {
  const { decided, signed } = decisionRange(CLOSES);
  assert.deepEqual([sastDate(decided), sastDate(signed)], ["16 Nov 2026", "16 Dec 2026"]);
  // The guide counts the closing day itself as day one.
  assert.equal((Date.parse(signed) - Date.parse(CLOSES)) / 86_400_000 + 1, TOTAL_DAYS);
  assert.equal(sastDate(decisionRange("2026-12-01T16:00:00+02:00").signed), "25 Feb 2027");
});

test("every farm has an address of its own that needs no escaping", () => {
  const ids = FARM_NOTICES.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
});

test("a farm's map marks exactly the districts it is listed under", () => {
  for (const n of FARM_NOTICES) {
    const { districts } = farmMap(n);
    assert.equal(districts.filter((d) => d.here).length, districtsOf(n).length, n.id);
    for (const { d } of districts) assert.match(d, /^M[\d\sLMZ-]+Z$/);
  }
});

test("only a farm with a matched parcel or printed coordinates is pinned, inside the picture", () => {
  for (const n of FARM_NOTICES) {
    const { pin, width, height } = farmMap(n);
    assert.equal(pin !== null, Boolean(parcelFor(n.id) ?? n.coordinates), n.id);
    if (pin) assert.ok(pin[0] > 0 && pin[0] < width && pin[1] > 0 && pin[1] < height, n.id);
  }
});

test("a district the notice did not name is explained", () => {
  for (const n of FARM_NOTICES)
    assert.equal(placedNote(n) !== null, n.placedBy !== undefined && n.placedBy !== "notice", n.id);
});
