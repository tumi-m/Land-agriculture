/**
 * Everything the film says, taken from the app's own content and geometry.
 * No number is typed in here: each is counted or read from the same sources
 * the Land Locator shows, and carries that source and its date, so a frame
 * of the film can be checked the same way a screen of the app can.
 */
import { DISTRICTS, PROVINCE_SHAPES, path } from "@/lib/geo";
import { FARM_NOTICES, NOTICE_CHECKED, NOTICE_INDEX } from "@/content/farm-notices";
import { noticeInDistrict } from "@/lib/exploded-map";
import { STAGES, TOTAL_DAYS } from "@/content/process";
import { CONTENT_REVIEWED } from "@/content/meta";
import STATS from "@/data/district-stats.json";
import COLOURS from "../../../scripts/data/raster-colors.json";
import SKIN from "../../../public/data/layers/skin.json";

/** "2026-09-09" → "9 Sep 2026", without the runtime's locale data. It never breaks across two lines. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${d}\u00a0${month}\u00a0${y}`;
}

export const COUNTS = {
  provinces: PROVINCE_SHAPES.length,
  districts: DISTRICTS.length,
  notices: FARM_NOTICES.length,
};

export const SOURCES = {
  boundaries: `District boundaries: Code for Germany click_that_hood (${STATS.boundaries.date}), names updated to current official names`,
  land: "Land cover: ESA WorldCover 2021 v200, on a grid of about 1.7 km. Heights: Mapzen Terrain Tiles, about 2.3 km, drawn 17 times taller than real",
  cover: "Land cover: ESA WorldCover 2021 v200",
  notices: `DLRRD 2026 state farm lease adverts, reviewed ${longDate(NOTICE_CHECKED)}`,
  noticesUrl: NOTICE_INDEX,
  route: `State land policy and departmental directories, reviewed ${longDate(CONTENT_REVIEWED)}`,
  process: `Approximate stage durations from state land lease policy as summarised in the guide, reviewed ${longDate(CONTENT_REVIEWED)}`,
};

/** The land's colours, for the ones that cover enough of it to be asked about. */
export const COVER = (["10", "20", "30", "40", "60"] as const).map((id) => ({
  name: SKIN.legend[id].replace(/ \/.*/, "").replace("Bare", "Bare or sparse"),
  tint: SKIN.tints[id],
}));

export interface NoticePin {
  district: string;
  /** The notices in this district. A notice spanning two districts is in both. */
  ids: string[];
  /** On the app's map, in its projected pixels. */
  at: [number, number];
}

/**
 * One pin per district that has reviewed notices, at the district's centre.
 * A district centre is not a farm location — the film says so on screen.
 * Notices whose district is still awaiting confirmation get no pin, and a
 * notice that spans two districts gets one in each — so notices are counted
 * by id, never by adding up pins.
 */
export const NOTICE_PINS: NoticePin[] = DISTRICTS.map((d) => {
  const ids = FARM_NOTICES.filter((n) => noticeInDistrict(n, d)).map((n) => n.id);
  return { district: d.name, ids, at: path.centroid(d.geometry) };
})
  .filter((p) => p.ids.length > 0)
  .sort((a, b) => a.at[0] - b.at[0]);

/** How the notices fall: placed in a district, spanning two, or awaiting one. */
const pinned = new Set(NOTICE_PINS.flatMap((p) => p.ids));
export const NOTICE_PLACEMENT = {
  placed: pinned.size,
  awaiting: FARM_NOTICES.length - pinned.size,
  spanning: FARM_NOTICES.filter((n) => NOTICE_PINS.filter((p) => p.ids.includes(n.id)).length > 1).length,
};

/** When the last of the reviewed adverts closed, by its own closing date. */
const LAST = FARM_NOTICES.map((n) => n.closes).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)!;
export const LAST_CLOSED = longDate(LAST);

export const PROCESS = {
  stages: STAGES.map((s) => ({ id: s.id, actor: s.actor, name: s.name, days: s.days, duration: s.duration })),
  totalDays: TOTAL_DAYS,
};

/** The district the film opens: steep, with a dry side and a wet one. */
export const FEATURED = { id: "cape-winelands-district", province: "WC" } as const;

const featured = STATS.districts[FEATURED.id];
const cover = Object.entries(featured.landCover.shares).sort((a, b) => b[1] - a[1])[0];

/** What each layer of the featured district says, in LAND_LAYERS order. */
export const FEATURED_LAYERS = {
  name: featured.name,
  layers: [
    {
      name: "Land cover",
      says: `${SKIN.legend[cover[0] as keyof typeof SKIN.legend]} is the largest share, ${Math.round(cover[1] * 100)}%`,
      source: `ESA WorldCover v200, ${featured.landCover.date}`,
    },
    {
      name: "Soil",
      says: `pH ${featured.soilPh.mean.toFixed(1)} on average`,
      source: `SoilGrids 2.0, ${featured.soilPh.date}`,
    },
    {
      name: "Rain",
      says: `${featured.rain.mean} mm a year on average`,
      source: `CHIRPS v2.0, ${featured.rain.date}`,
    },
    {
      name: "State land",
      says: `${featured.notices.count} lease ${featured.notices.count === 1 ? "advert" : "adverts"} in 2026`,
      source: `DLRRD, ${longDate(featured.notices.date)}`,
    },
  ],
  /** What the colours of the measured layers run between. */
  keys: {
    Soil: { low: "acid", high: "alkaline", ramp: COLOURS["soil-ph"].ramp.slice(1, -1).map(([, c]) => String(c)) },
    Rain: { low: "dry", high: "wet", ramp: COLOURS.rain.ramp.slice(0, 8).map(([, c]) => String(c)) },
  } as Record<string, { low: string; high: string; ramp: string[] } | undefined>,
  note: "Estimates on a grid of about 1.7 km.\nA layer\u2019s thickness is not a depth.",
};
