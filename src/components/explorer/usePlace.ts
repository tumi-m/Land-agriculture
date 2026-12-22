"use client";

import { useMemo } from "react";
import { FARM_NOTICES, noticeStatus, type FarmNotice } from "@/content/farm-notices";
import { PROVINCES } from "@/content/provinces";
import { noticesForDistrict } from "@/lib/exploded-map";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";
import { useMountedNow } from "@/lib/useMountedNow";
import { useExplorer, type LandLayerId, type Selection } from "@/state/explorer";

export const shortDistrict = (name: string) =>
  name.replace(/ (District|Metropolitan|Metro)( Municipality)?$/, "");

/** The province a selection lies in; a farm advert names its own. */
export function provinceOf(selection: Selection): ProvinceCode | null {
  if ("province" in selection) return selection.province;
  if (selection.kind === "notice") {
    const { id } = selection;
    return FARM_NOTICES.find((n) => n.id === id)?.province ?? null;
  }
  return null;
}

export interface Place {
  province: ProvinceCode | null;
  district: { id: string; name: string } | null;
  /** The layer being read; a district on its own opens on Government land. */
  layer: LandLayerId;
  /** What this place is called on the map. */
  name: string;
  /** The reviewed state farm adverts in it. */
  notices: FarmNotice[];
}

/** Where the reader is, in the words the title and the panel both use. */
export function usePlace(): Place {
  const selection = useExplorer((s) => s.selection);
  return useMemo(() => {
    const province = provinceOf(selection);
    const id = "district" in selection ? selection.district : null;
    const district =
      province && id
        ? (DISTRICTS_BY_PROVINCE[province].find((d) => d.id === id) ?? null)
        : null;
    return {
      province,
      district,
      layer: selection.kind === "layer" ? selection.layer : "opportunity",
      name: district
        ? shortDistrict(district.name)
        : province
          ? PROVINCES[province].name
          : "South Africa",
      notices:
        province && district
          ? noticesForDistrict(province, district.id)
          : FARM_NOTICES.filter((n) => !province || n.province === province),
    };
  }, [selection]);
}

/**
 * How many of these adverts still have a deadline ahead, by the reader's own
 * clock. Null until the browser has one, so the server never claims it.
 */
export function useOpenCount(notices: FarmNotice[]): number | null {
  const now = useMountedNow();
  return useMemo(
    () =>
      now === null
        ? null
        : notices.filter((n) => noticeStatus(n, new Date(now)) === "Deadline ahead").length,
    [notices, now],
  );
}
