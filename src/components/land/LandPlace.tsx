"use client";

import type { ReactNode, Ref } from "react";
import { PROVINCES } from "@/content/provinces";
import type { FarmNotice } from "@/content/farm-notices";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import { plural } from "@/lib/format";
import type { ProvinceCode } from "@/lib/types";
import Locator from "@/components/explorer/Locator";
import { shortDistrict } from "@/components/explorer/usePlace";
import { IconArrowRight, IconChevronRight } from "@/components/ui/icons";

/**
 * The place on the map: its name, the way back out, and its state farm
 * adverts. On a wide screen a plate down the left; on a small one a band of
 * the header's water, whose button opens the adverts in the sheet.
 */
export default function LandPlace({
  province,
  district,
  notices,
  title,
  onProvince,
  onDistrict,
  onAdverts,
  children,
}: {
  province: ProvinceCode | null;
  district: string | null;
  notices: FarmNotice[];
  /** Takes focus when a panel closes, so the reader is not lost. */
  title: Ref<HTMLHeadingElement>;
  onProvince: (code: ProvinceCode | null) => void;
  onDistrict: (id: string | null) => void;
  /** Opens the adverts, where they are not already listed here. */
  onAdverts: (() => void) | null;
  children?: ReactNode;
}) {
  const here = province && DISTRICTS_BY_PROVINCE[province].find((d) => d.id === district);
  const name = here ? shortDistrict(here.name) : province ? PROVINCES[province].name : "South Africa";
  return (
    <section className="land-place" data-overlay data-chrome data-edge="left top">
      <div className="land-place-head">
        <div>
          {province && (
            <nav className="stage-crumbs" aria-label="Where you are">
              <button type="button" onClick={() => onProvince(null)}>
                South Africa
              </button>
              {here && (
                <>
                  <IconChevronRight />
                  <button type="button" onClick={() => onDistrict(null)}>
                    {PROVINCES[province].name}
                  </button>
                </>
              )}
            </nav>
          )}
          <h1 key={name} ref={title} tabIndex={-1}>
            {name}
          </h1>
        </div>
        {province && <Locator province={province} district={here ? here.id : null} />}
        {onAdverts && (
          <button type="button" className="btn-solid land-open" aria-haspopup="true" onClick={onAdverts}>
            {notices.length ? `${notices.length} ${plural(notices.length, "advert")}` : "Adverts"}
            <IconArrowRight />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
