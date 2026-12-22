import {
  ADVERTISED_ACCOUNTED,
  ADVERTISED_FARMS,
  ADVERTISED_TOTAL_PUBLISHED,
  PROVINCES,
  PROVINCE_ORDER,
  RELEASED_PRODUCERS,
  RELEASED_TOTAL,
} from "@/content/provinces";
import { group } from "./format";
import type { ProvinceCode } from "./types";

export type Metric = "advertised" | "released" | "share";

export const METRICS: {
  id: Metric;
  label: string;
  unit: string;
  note: string;
}[] = [
  {
    id: "advertised",
    label: "Advertised",
    unit: "ha",
    note: "Hectares put out for lease in the October 2020 tranche.",
  },
  {
    id: "released",
    label: "Released",
    unit: "ha",
    note: "Hectares actually handed to producers in February 2020.",
  },
  {
    id: "share",
    label: "State land",
    unit: "%",
    note: "Share of the province’s registered surface that the state already owns.",
  },
];

export function valueOf(code: ProvinceCode, metric: Metric): number | null {
  const p = PROVINCES[code];
  if (metric === "advertised") return p.advertised2020;
  if (metric === "released") return p.released2020;
  return p.stateLandSharePct;
}

/** Unknown values rank after known zeroes. The search matches farming profiles too. */
export function rankProvinces(metric: Metric, query = ""): ProvinceCode[] {
  const term = query.trim().toLowerCase();
  return [...PROVINCE_ORDER]
    .filter((code) =>
      `${PROVINCES[code].name} ${PROVINCES[code].commodities.join(" ")}`
        .toLowerCase()
        .includes(term),
    )
    .sort((a, b) => (valueOf(b, metric) ?? -1) - (valueOf(a, metric) ?? -1));
}

/** When each figure was true, and what it cannot tell a reader. */
export const METRIC_LIMITS: Record<Metric, { when: string | null; limits: string }> = {
  advertised: {
    when: "Oct 2020",
    limits: `A past round, not land you can apply for today. It was announced as ${group(ADVERTISED_TOTAL_PUBLISHED)} ha on ${ADVERTISED_FARMS} farms, but the provincial figures add up to ${group(ADVERTISED_ACCOUNTED)} ha. The rest was not split by province. A province at 0 ha was left out of the round.`,
  },
  released: {
    when: "Feb 2020",
    limits: `A past round, not land you can apply for today. The figures add up to ${group(RELEASED_TOTAL)} ha, given to ${RELEASED_PRODUCERS} producers. “Not recorded” does not mean none.`,
  },
  share: {
    when: null,
    limits:
      "The year these shares were measured is not recorded. They do not say how much of the land can be farmed, or how much is free. “Not recorded” does not mean none.",
  },
};

/** A value with its unit, or the plain statement that nobody published one. */
export function amountOf(code: ProvinceCode, metric: Metric): string {
  const value = valueOf(code, metric);
  if (value === null) return "Not recorded";
  return metric === "share" ? `${value}%` : `${group(value)} ha`;
}

/** What the figures say, in one line: who has the most, and how much. */
export function findingOf(metric: Metric): string {
  const [first] = rankProvinces(metric);
  const { name } = PROVINCES[first];
  const amount = amountOf(first, metric);
  if (metric === "advertised") return `${name} had the most land advertised: ${amount}`;
  if (metric === "released") return `${name} had the most land released: ${amount}`;
  return `${name} has the largest share of state land: ${amount}`;
}
