/**
 * Guided stories: short walks across the model, one place at a time.
 *
 * A stop says where to stand and what to see there. Its figures are counted
 * from the app's own records on every build, never typed in here, so a story
 * cannot fall behind the data it is about.
 */
import { FARM_NOTICES, NOTICE_CHECKED, type FarmNotice } from "@/content/farm-notices";
import { CONTENT_REVIEWED } from "@/content/meta";
import {
  ADVERTISED_ACCOUNTED,
  ADVERTISED_FARMS,
  ADVERTISED_TOTAL_PUBLISHED,
  PROVINCES,
  PROVINCE_ORDER,
  RELEASED_PRODUCERS,
  RELEASED_TOTAL,
} from "@/content/provinces";
import STATS from "@/data/district-stats.json";
import { phBand } from "@/lib/district-data";
import { noticesForDistrict } from "@/lib/exploded-map";
import { group, sastDate, shortDate } from "@/lib/format";
import { shortDistrict } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";
import type { LandLayerId, Selection } from "@/state/explorer";

export interface Bar {
  name: string;
  value: number;
  /** The value as it is written. */
  shown: string;
  /** The one this stop is about. */
  here?: boolean;
}

export interface Stop {
  at: Selection;
  title: string;
  say: string;
  figure?: { value: string; label: string };
  /** What the bars measure, said above them. */
  measure?: string;
  bars?: Bar[];
  /** The model's layer the bars belong to, whose colour they take. */
  layer?: LandLayerId;
  source: { source: string; date: string; resolution?: string; note?: string };
}

export interface Story {
  id: string;
  title: string;
  about: string;
  stops: Stop[];
  /** Where to go with what the story showed. */
  then: { href: string; label: string };
}

type District = (typeof STATS.districts)[keyof typeof STATS.districts];
const DISTRICTS = Object.entries(STATS.districts as Record<string, District>).map(([id, d]) => ({
  id,
  province: d.province as ProvinceCode,
  name: shortDistrict(d.name),
  rain: d.rain.mean,
  ph: d.soilPh.mean,
  cover: d.landCover.shares as Record<string, number>,
}));
type Read = (typeof DISTRICTS)[number];
const district = (id: string) => DISTRICTS.find((d) => d.id === id)!;
const most = (of: (d: Read) => number) => DISTRICTS.reduce((a, b) => (of(b) > of(a) ? b : a));

const COUNTRY: Selection = { kind: "country" };
const inProvince = (province: ProvinceCode): Selection => ({ kind: "province", province });
const inLayer = (d: Read, layer: LandLayerId): Selection => ({
  kind: "layer",
  province: d.province,
  district: d.id,
  layer,
});
/** A province as it is spoken of: "the Free State", but "Limpopo". */
const called = ({ code, name }: { code: ProvinceCode; name: string }) =>
  ["FS", "EC", "WC", "NC"].includes(code) ? `the ${name}` : name;
/** "Livestock / red meat" as it reads in a sentence. */
const forUse = (n: FarmNotice) => n.use.toLowerCase().replace(" / ", " and ").replace(" & ", " and ");
const percent = (share: number) => `${Math.round(share * 100)}%`;

/* --- Where the 2020 hectares went ------------------------------------------------- */

const RELEASED = PROVINCE_ORDER.flatMap((code) => {
  const hectares = PROVINCES[code].released2020;
  return hectares === null ? [] : [{ code, name: PROVINCES[code].name, hectares }];
}).sort((a, b) => b.hectares - a.hectares);
const releasedBars = (here?: ProvinceCode): Bar[] =>
  RELEASED.map((r) => ({
    name: r.name,
    value: r.hectares,
    shown: `${group(r.hectares)} ha`,
    here: r.code === here,
  }));
const RELEASE_SOURCE = {
  source: "Published figures for the February 2020 release",
  date: `reviewed ${shortDate(CONTENT_REVIEWED)}`,
};
const [first, second, third] = RELEASED;
const last = RELEASED[RELEASED.length - 1];
const topThree = first.hectares + second.hectares + third.hectares;
const mostAdvertised = [...PROVINCE_ORDER].sort(
  (a, b) => PROVINCES[b].advertised2020 - PROVINCES[a].advertised2020,
)[0];
const releaseStop = (of: (typeof RELEASED)[number], title: string, say: string): Stop => ({
  at: inProvince(of.code),
  title,
  say: `${group(of.hectares)} ha was released here. ${say}`,
  measure: "Released in February 2020",
  bars: releasedBars(of.code),
  source: RELEASE_SOURCE,
});

const hectares: Story = {
  id: "hectares",
  title: "Where the 2020 hectares went",
  about: "Who got state farmland in the February 2020 release, province by province.",
  stops: [
    {
      at: COUNTRY,
      title: "One release, six provinces",
      say: `In February 2020 the state released farmland to ${RELEASED_PRODUCERS} producers. The figures name six of the nine provinces, and they did not share it evenly.`,
      figure: { value: `${group(RELEASED_TOTAL)} ha`, label: `released to ${RELEASED_PRODUCERS} producers` },
      measure: "Released in February 2020",
      bars: releasedBars(),
      source: RELEASE_SOURCE,
    },
    releaseStop(
      first,
      `${first.name} had the most`,
      `${percent(first.hectares / RELEASED_TOTAL)} of the whole release went to this one province.`,
    ),
    releaseStop(
      second,
      `Then ${second.name}`,
      mostAdvertised === second.code
        ? `Later that year it also had the most state land advertised: ${group(PROVINCES[second.code].advertised2020)} ha in the October 2020 round.`
        : `${percent(second.hectares / RELEASED_TOTAL)} of the whole release.`,
    ),
    releaseStop(
      third,
      `${third.name} makes three`,
      `Together, these three provinces hold ${percent(topThree / RELEASED_TOTAL)} of everything released.`,
    ),
    releaseStop(
      last,
      `Very little in ${called(last)}`,
      `It is the smallest figure of the six. ${first.name} had about ${Number((first.hectares / last.hectares).toPrecision(2))} times as much.`,
    ),
    {
      at: inProvince("NC"),
      title: "Some provinces have no figure",
      say: "The Northern Cape took part through regular rounds instead of this one, so no hectares are published for it. That does not mean none.",
      figure: { value: "Not recorded", label: "released in the Northern Cape, February 2020" },
      source: RELEASE_SOURCE,
    },
    {
      at: COUNTRY,
      title: "The next round was bigger, and vaguer",
      say: `In October 2020 the state announced ${ADVERTISED_FARMS} farms. The provinces’ own figures add up to ${group(ADVERTISED_ACCOUNTED)} ha. The rest was never split by province. Both rounds are over: this is not land you can apply for today.`,
      figure: { value: `${group(ADVERTISED_TOTAL_PUBLISHED)} ha`, label: "announced in October 2020" },
      source: { ...RELEASE_SOURCE, source: "Published figures for the October 2020 round" },
    },
  ],
  then: { href: "/guide#history", label: "Read the longer history" },
};

/* --- What the rain decides ---------------------------------------------------------- */

const wettest = most((d) => d.rain);
const driest = most((d) => -d.rain);
const cropped = most((d) => d.cover["40"] ?? 0);
const orange = district("zf-mgcawu-district");
const RAIN_STOPS = [wettest, cropped, orange, driest].sort((a, b) => b.rain - a.rain);
const rainBars = (here?: Read): Bar[] =>
  RAIN_STOPS.map((d) => ({ name: d.name, value: d.rain, shown: `${d.rain} mm`, here: d.id === here?.id }));
const [anyDistrict] = Object.values(STATS.districts);
const RAIN_SOURCE = {
  source: "CHIRPS v2.0",
  resolution: "district average on a grid of about 1.7 km",
  date: anyDistrict.rain.date,
};
const COVER_SOURCE = {
  source: `${anyDistrict.landCover.source} and CHIRPS v2.0`,
  resolution: "district figures on a grid of about 1.7 km",
  date: `pictures from ${anyDistrict.landCover.date}, and rain ${anyDistrict.rain.date}`,
};
/** The one farm in the dry west advertised for crops and orchards. */
const kheis = FARM_NOTICES.find((n) => n.id === "kheis-rooisand")!;
const kheisWater = kheis.facts.join(" ").match(/(\d+) ha water-use/)?.[1];
const sourer = DISTRICTS.filter((d) => d.ph > wettest.ph).length;

const rain: Story = {
  id: "rain",
  title: "What the rain decides",
  about: "From the wettest district to the driest, and what each can grow.",
  stops: [
    {
      at: COUNTRY,
      title: "Wet in the east, dry in the west",
      say: `The wettest of the ${DISTRICTS.length} districts gets about ${Math.round(wettest.rain / driest.rain)} times the rain of the driest. We will walk from one to the other.`,
      measure: "Rain in an average year",
      layer: "climate",
      bars: rainBars(),
      source: RAIN_SOURCE,
    },
    {
      at: inLayer(wettest, "climate"),
      title: `${wettest.name} is the wettest`,
      say: `${wettest.rain} mm falls here in an average year. The blue layer shows it: the darker the blue, the more falls there.`,
      measure: "Rain in an average year",
      layer: "climate",
      bars: rainBars(wettest),
      source: RAIN_SOURCE,
    },
    {
      at: inLayer(wettest, "soil"),
      title: "Rain changes the soil",
      say: `Over many years, heavy rain washes lime out of soil and leaves it acidic. The soil here is more acidic than in ${sourer} of the other ${DISTRICTS.length - 1} districts. Many crops then need lime, so test before you plant.`,
      figure: { value: `pH ${wettest.ph.toFixed(1)}`, label: `${phBand(wettest.ph)}, on average` },
      source: {
        source: "SoilGrids 2.0, top 30 cm",
        resolution: "district average on a grid of about 1.7 km",
        date: anyDistrict.soilPh.date,
        note: "A model’s estimate, not a soil test",
      },
    },
    {
      at: inLayer(cropped, "land"),
      title: `${cropped.name} is crop country`,
      say: `It has the largest share of cropland of any district, on ${cropped.rain} mm of rain a year.`,
      figure: { value: percent(cropped.cover["40"]), label: "of the district is cropland" },
      measure: "Rain in an average year",
      layer: "climate",
      bars: rainBars(cropped),
      source: COVER_SOURCE,
    },
    {
      at: inLayer(orange, "opportunity"),
      title: "A river can stand in for rain",
      say: `Only ${orange.rain} mm falls here, and most of its state farms were advertised for livestock. But ${kheis.name}, partly in this district, was advertised for ${forUse(kheis)}. Its notice states ${kheisWater} ha of water rights, which you would have to confirm.`,
      measure: "Rain in an average year",
      layer: "climate",
      bars: rainBars(orange),
      source: {
        source: "CHIRPS v2.0 and DLRRD lease adverts",
        date: `${anyDistrict.rain.date}, and checked ${shortDate(NOTICE_CHECKED)}`,
      },
    },
    {
      at: inLayer(driest, "land"),
      title: `${driest.name} is the driest`,
      say: `With ${driest.rain} mm a year, ${percent(driest.cover["60"])} of it is bare or thinly covered ground. Land like this feeds few animals, so a farm has to be large.`,
      figure: { value: percent(driest.cover["60"]), label: "is bare or sparse vegetation" },
      measure: "Rain in an average year",
      layer: "climate",
      bars: rainBars(driest),
      source: COVER_SOURCE,
    },
    {
      at: COUNTRY,
      title: "An average hides the dry years",
      say: "These are averages over 30 years and whole districts. Your farm will differ, and so will next year. In the Land view, tap any spot to read its own rain, soil and nearest water.",
      source: RAIN_SOURCE,
    },
  ],
  then: { href: "/?view=land", label: "Read a spot on the land" },
};

/* --- The Northern Cape's adverts ------------------------------------------------------ */

const NC = FARM_NOTICES.filter((n) => n.province === "NC");
const biggest = (notices: FarmNotice[]) => notices.reduce((a, b) => (b.hectares > a.hectares ? b : a));
const smallest = NC.reduce((a, b) => (b.hectares < a.hectares ? b : a));
const stock = NC.filter((n) => n.use === "Livestock / red meat").length;
const closings = NC.map((n) => n.closes).sort((a, b) => Date.parse(a) - Date.parse(b));
const NC_STOPS = ["zf-mgcawu-district", "john-taolo-gaetsewe-district", "pixley-ka-seme-district", "namakwa-district"]
  .map(district)
  .map((d) => ({ ...d, notices: noticesForDistrict("NC", d.id) }))
  .sort((a, b) => b.notices.length - a.notices.length);
const adverts = (n: number) => `${n} ${n === 1 ? "advert" : "adverts"}`;
const ncBars = (here?: string): Bar[] =>
  NC_STOPS.map((d) => ({
    name: d.name,
    value: d.notices.length,
    shown: adverts(d.notices.length),
    here: d.id === here,
  }));
const placed = new Set(NC_STOPS.flatMap((d) => d.notices.map((n) => n.id)));
const unplaced = NC.length - placed.size;
const spanning = NC_STOPS.reduce((sum, d) => sum + d.notices.length, 0) - placed.size;
const NOTICE_SOURCE = {
  source: "DLRRD 2026 state farm lease adverts",
  date: `checked ${shortDate(NOTICE_CHECKED)}`,
};
/** What sets each district apart, said of its own adverts. */
const ncSay = (d: (typeof NC_STOPS)[number]) => {
  const big = biggest(d.notices);
  const shared = d.notices.find((n) => (n.districtIds?.length ?? 0) > 1);
  return [
    `The largest is ${big.name}: ${group(big.hectares)} ha, for ${forUse(big)}.`,
    shared && `${shared.name} lies across two districts, so it is counted in both.`,
    `The district gets ${d.rain} mm of rain a year.`,
  ]
    .filter(Boolean)
    .join(" ");
};

const northernCape: Story = {
  id: "northern-cape",
  title: `The Northern Cape’s ${NC.length} adverts`,
  about: "Where the state offered farms in 2026, how big they were and what for.",
  stops: [
    {
      at: inProvince("NC"),
      title: `${NC.length} farms, one dry province`,
      say: `The state owns about ${PROVINCES.NC.stateLandSharePct}% of the Northern Cape, a small share. Yet ${NC.length} of the ${FARM_NOTICES.length} adverts we have read from 2026 are here.`,
      figure: {
        value: `${group(Math.round(NC.reduce((sum, n) => sum + n.hectares, 0)))} ha`,
        label: `in ${adverts(NC.length)}`,
      },
      measure: "Adverts by district",
      bars: ncBars(),
      source: NOTICE_SOURCE,
    },
    ...NC_STOPS.map(
      (d): Stop => ({
        at: inLayer(d, "opportunity"),
        title: `${d.name}: ${adverts(d.notices.length)}`,
        say: ncSay(d),
        figure: {
          value: `${group(Math.round(d.notices.reduce((sum, n) => sum + n.hectares, 0)))} ha`,
          label: `in ${adverts(d.notices.length)}`,
        },
        measure: "Adverts by district",
        bars: ncBars(d.id),
        source: { source: "DLRRD lease adverts and CHIRPS v2.0", date: `${NOTICE_SOURCE.date}, and ${anyDistrict.rain.date}` },
      }),
    ),
    {
      at: inProvince("NC"),
      title: "Big is not the same as good",
      say: `${stock} of the ${NC.length} were for livestock alone. On dry land, what counts is how many animals the veld can carry, not the hectares. The smallest farm, ${smallest.name}, was the one for ${forUse(smallest)}.`,
      figure: {
        value: `${group(smallest.hectares)} to ${group(biggest(NC).hectares)} ha`,
        label: "smallest and largest farm advertised",
      },
      source: NOTICE_SOURCE,
    },
    {
      at: COUNTRY,
      title: "What to do with this",
      say: [
        `These adverts closed between ${sastDate(closings[0])} and ${sastDate(closings[closings.length - 1])}. Get your papers ready before new ones open.`,
        unplaced > 0 &&
          `The notice for ${NC.filter((n) => !placed.has(n.id)).map((n) => n.name).join(" and ")} does not give a district we could confirm, so it is not on the map.`,
      ]
        .filter(Boolean)
        .join(" "),
      source: NOTICE_SOURCE,
    },
  ],
  then: { href: "/guide?province=NC#route", label: "Find my route to a lease" },
};

export const STORIES: Story[] = [rain, northernCape, hectares];
/** For the tests: what the adverts' district counts leave out or count twice. */
export const NC_COUNTS = { total: NC.length, unplaced, spanning };

export const storyOf = (id: string) => STORIES.find((s) => s.id === id) ?? null;
