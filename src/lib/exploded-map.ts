import { DISTRICTS_BY_PROVINCE } from "./geo";
import { LAYERS } from "@/design/ramps";
import {
  FARM_NOTICES,
  noticeStatus,
  type FarmNotice,
} from "@/content/farm-notices";
import type { ProvinceCode } from "./types";
export const LAND_LAYERS = [
  {
    id: "land",
    name: "Land cover",
    colour: LAYERS.land,
    description:
      "District boundaries provide the geographic frame. Open a verified parcel in the terrain view for its cadastral outline.",
  },
  {
    id: "soil",
    name: "Soil",
    colour: LAYERS.soil,
    description:
      "Soil samples and field assessments are still required. This slice organises soil information; its thickness and colour do not represent measured geology.",
  },
  {
    id: "climate",
    name: "Water & climate",
    colour: LAYERS.climate,
    description:
      "Inspect a point in the terrain view for NASA rainfall and temperature estimates. River proximity does not establish irrigation rights.",
  },
  {
    id: "opportunity",
    name: "Government land",
    colour: LAYERS.opportunity,
    description:
      "Reviewed government lease notices linked to this district. Confirm the deadline and offer status in the source notice.",
  },
] as const;
export type LandLayer = (typeof LAND_LAYERS)[number]["id"];
export function noticeInDistrict(
  notice: FarmNotice,
  district: { id: string; name: string; province: ProvinceCode },
) {
  return (
    notice.province === district.province &&
    (notice.districtIds
      ? notice.districtIds.includes(district.id)
      : district.name.toLowerCase().includes(notice.district.toLowerCase()))
  );
}
/**
 * How the reviewed notices fall across districts. Counted by notice, never
 * by adding up districts: a notice that spans two districts is placed once
 * and also counted as spanning.
 */
export function noticePlacement(notices: FarmNotice[] = FARM_NOTICES) {
  const districts = Object.values(DISTRICTS_BY_PROVINCE).flat();
  const hits = notices.map((n) => districts.filter((d) => noticeInDistrict(n, d)).length);
  return {
    notices: notices.length,
    placed: hits.filter((h) => h > 0).length,
    spanning: hits.filter((h) => h > 1).length,
    awaiting: hits.filter((h) => h === 0).length,
    districts: districts.filter((d) => notices.some((n) => noticeInDistrict(n, d))).length,
  };
}
export function noticesForDistrict(province: ProvinceCode, id: string) {
  const district = DISTRICTS_BY_PROVINCE[province].find((d) => d.id === id);
  return district
    ? FARM_NOTICES.filter((n) => noticeInDistrict(n, district))
    : [];
}
export function explosionOffset(
  centre: [number, number],
  parent: [number, number],
  amount: number,
  /** The furthest a piece may travel, in scene units. */
  reach = 14,
): [number, number] {
  const dx = centre[0] - parent[0],
    dz = centre[1] - parent[1];
  const length = Math.hypot(dx, dz);
  const scale = (Math.max(0, Math.min(1, amount)) * reach) / Math.max(length, 8);
  return [dx * scale, dz * scale];
}
/**
 * Where a layer sits in a district's stack, counted from the floor. The land
 * you would stand on is on top, the soil under it, water under that, and the
 * government land register at the base, so a closed stack looks like the
 * place itself and opening it digs down.
 */
export function stackLevel(layerIndex: number) {
  return LAND_LAYERS.length - 1 - layerIndex;
}
/** Height of a stack level above the floor: closed at 0, fully opened at 1. */
export function sliceHeight(level: number, amount: number) {
  return level * (0.5 + Math.max(0, Math.min(1, amount)) * 5);
}

/** Fit the model to the usable viewport, including narrow portrait canvases. */
export function modelDistance(span: number, aspect: number, fov = 38) {
  const distance =
    (Math.max(35, span) /
      (2 * Math.tan((fov * Math.PI) / 360)) /
      Math.max(0.2, Math.min(1, aspect))) *
    1.12;
  return Math.min(650, Math.max(50, distance));
}
/**
 * Heights for a column of labels: each beside what it names, pushed down only
 * as far as it takes not to touch the one above, and the column kept inside
 * its range.
 */
export function spacedLabels(
  desired: number[],
  min: number,
  max: number,
  gap = 34,
): number[] {
  if (!desired.length) return [];
  const effective = Math.min(
    gap,
    Math.max(0, (max - min) / Math.max(1, desired.length - 1)),
  );
  const placed: number[] = [];
  for (const [i, y] of desired.entries())
    placed.push(Math.max(y, i ? placed[i - 1] + effective : min));
  // Anything past the end is pushed back up, last first.
  for (let i = placed.length - 1, floor = max; i >= 0; i--, floor -= effective)
    placed[i] = Math.min(placed[i], floor);
  return placed;
}

export function noticeCountLabel(notices: FarmNotice[], now = new Date()) {
  if (!notices.length) return "Coverage incomplete";
  const open = notices.filter(
    (n) => noticeStatus(n, now) === "Deadline ahead",
  ).length;
  return open
    ? `${open} deadline ahead · ${notices.length} advert${notices.length === 1 ? "" : "s"}`
    : `${notices.length} past advert${notices.length === 1 ? "" : "s"}`;
}
