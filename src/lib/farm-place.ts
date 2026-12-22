/**
 * Where a farm advert is, as far as its notice says: the districts it lies
 * in, and a small map of its province with those districts marked.
 */
import type { FarmNotice } from "@/content/farm-notices";
import { parcelFor } from "@/lib/cadastre";
import { noticeInDistrict } from "@/lib/exploded-map";
import {
  DISTRICTS_BY_PROVINCE,
  PROVINCE_BOXES,
  cachedPath,
  project,
  type DistrictShape,
} from "@/lib/geo";

export function districtsOf(notice: FarmNotice): DistrictShape[] {
  return DISTRICTS_BY_PROVINCE[notice.province].filter((d) => noticeInDistrict(notice, d));
}

export interface FarmMap {
  width: number;
  height: number;
  districts: { id: string; d: string; here: boolean }[];
  /** Where the parcel was matched, or else the point the notice prints. */
  pin: [number, number] | null;
}

/** The province's longer side, in the map's own units. */
const SIZE = 480;
const MARGIN = 4;

/**
 * The province fitted to one size, on whole units: a page carries its map in
 * its HTML, and points closer together than a pixel are only weight.
 */
export function farmMap(notice: FarmNotice): FarmMap {
  const box = PROVINCE_BOXES[notice.province];
  const scale = SIZE / Math.max(box.width, box.height);
  const width = Math.round(box.width * scale) + MARGIN * 2;
  const height = Math.round(box.height * scale) + MARGIN * 2;
  const x = (v: number) => Math.round((v - box.x) * scale + MARGIN);
  const y = (v: number) => Math.round((v - box.y) * scale + MARGIN);
  const redraw = (d: string) =>
    d
      .split("Z")
      .filter(Boolean)
      .map((ring) => {
        const points = ring
          .slice(1)
          .split("L")
          .map((p) => p.split(",").map(Number))
          .map(([px, py]) => `${x(px)} ${y(py)}`)
          .filter((p, i, all) => p !== all[i - 1]);
        return points.length > 2 ? `M${points.join("L")}Z` : "";
      })
      .join("");
  const here = new Set(districtsOf(notice).map((d) => d.id));
  const known = parcelFor(notice.id)?.properties.coordinates ?? notice.coordinates;
  const at = known && project(known);
  return {
    width,
    height,
    // The marked ones last, so their outline is not cut by a neighbour's.
    districts: DISTRICTS_BY_PROVINCE[notice.province]
      .map((d) => ({ id: d.id, d: redraw(cachedPath(d.id, d.geometry)), here: here.has(d.id) }))
      .sort((a, b) => Number(a.here) - Number(b.here)),
    pin: at ? [x(at[0]), y(at[1])] : null,
  };
}

/** What put the farm in its district, when the notice does not name one. */
export function placedNote({ placedBy }: FarmNotice): string | null {
  if (placedBy === "coordinates")
    return "The notice names no province or municipality. This farm sits in the district its printed coordinates fall inside.";
  if (placedBy === "municipality")
    return "The notice names no district. This is the district of the local municipality it does name.";
  if (placedBy === "office")
    return "The notice names no district or municipality. Only the provincial office that takes the application is known.";
  return null;
}
