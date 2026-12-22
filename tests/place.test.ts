import assert from "node:assert/strict";
import { test } from "node:test";
import { provinceOf } from "../src/components/explorer/usePlace";
import { shortDistrict } from "../src/lib/geo";
import { FARM_NOTICES } from "../src/content/farm-notices";
import { PROVINCE_ORDER } from "../src/content/provinces";
import { DISTRICTS, PROVINCE_NAMES_AT, PROVINCE_SHAPES } from "../src/lib/geo";

/** Where the reader is, and what the model letters on the land there. */

test("provinceOf reads the province a selection lies in", () => {
  assert.equal(provinceOf({ kind: "country" }), null);
  assert.equal(provinceOf({ kind: "province", province: "KZN" }), "KZN");
  assert.equal(
    provinceOf({ kind: "district", province: "LP", district: "vhembe-district" }),
    "LP",
  );
  assert.equal(
    provinceOf({ kind: "layer", province: "EC", district: "alfred-nzo-district", layer: "soil" }),
    "EC",
  );
});

test("a farm advert names its own province, and an unknown one names none", () => {
  for (const notice of FARM_NOTICES)
    assert.equal(provinceOf({ kind: "notice", id: notice.id }), notice.province, notice.id);
  assert.equal(provinceOf({ kind: "notice", id: "no-such-advert" }), null);
});

test("a spot on the ground does not claim a province", () => {
  assert.equal(provinceOf({ kind: "point", lng: 30.35, lat: -23.84 }), null);
  assert.equal(provinceOf({ kind: "parcel", sgCode: "T0LT00000000012300000" }), null);
  assert.equal(provinceOf({ kind: "photo", id: "any" }), null);
});

test("shortDistrict drops only the kind of municipality", () => {
  assert.equal(shortDistrict("Vhembe District"), "Vhembe");
  assert.equal(shortDistrict("Vhembe District Municipality"), "Vhembe");
  assert.equal(shortDistrict("eThekwini Metropolitan Municipality"), "eThekwini");
  // The words are part of a name anywhere but at its end.
  assert.equal(shortDistrict("District Six"), "District Six");
  const short = DISTRICTS.map((d) => shortDistrict(d.name));
  for (const [i, name] of short.entries()) {
    assert.ok(name && DISTRICTS[i].name.startsWith(name), DISTRICTS[i].name);
    assert.doesNotMatch(name, / (District|Metro|Metropolitan|Municipality)$/);
  }
  assert.equal(new Set(short).size, 52, "two districts share a short name");
});

/** Even-odd ray cast; a hole's ring flips the answer back. */
function contains(shape: GeoJSON.MultiPolygon, [x, y]: [number, number]) {
  let inside = false;
  for (const ring of shape.coordinates.flat())
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  return inside;
}

test("every province's name is lettered inside that province and no other", () => {
  assert.deepEqual(Object.keys(PROVINCE_NAMES_AT).sort(), [...PROVINCE_ORDER].sort());
  for (const code of PROVINCE_ORDER)
    assert.deepEqual(
      PROVINCE_SHAPES.filter((p) => contains(p.geometry, PROVINCE_NAMES_AT[code])).map((p) => p.code),
      [code],
    );
});
