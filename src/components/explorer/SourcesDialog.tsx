"use client";

import { useEffect, useRef } from "react";
import { CONTENT_REVIEWED, SOURCE_NOTE } from "@/content/meta";
import { NOTICE_CHECKED, NOTICE_INDEX } from "@/content/farm-notices";
import DISTRICT_STATS from "@/data/district-stats.json";
import { DEM_ATTRIBUTION } from "@/lib/dem";
import { LAND_KEY } from "@/lib/district-data";
import { INFRASTRUCTURE } from "@/lib/infrastructure";
import { shortDate } from "@/lib/format";
import type { useLiveData } from "@/lib/useLiveData";
import LiveStatus from "@/components/LiveStatus";
import { IconArrowOut, IconClose } from "@/components/ui/icons";
import GROUND from "../../../public/data/layers/ground.json";
import SKIN from "../../../public/data/layers/skin.json";
import SOIL_PH from "../../../public/data/layers/soil-ph.json";
import SOIL_CLAY from "../../../public/data/layers/soil-clay.json";
import RAIN from "../../../public/data/layers/rain.json";

const INFRA_SOURCES = Object.values(INFRASTRUCTURE);

/** Whose measurements these are, how old, how fine, and what they cannot say. */
export default function SourcesDialog({
  open,
  onClose,
  live,
}: {
  open: boolean;
  onClose: () => void;
  live: ReturnType<typeof useLiveData>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="dialog sources"
      aria-labelledby="sources-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id="sources-title">Sources and limits</h2>
        <button type="button" className="icon-button" aria-label="Close sources" onClick={onClose}>
          <IconClose />
        </button>
      </div>
      <div className="dialog-body">
        <dl>
          <div>
            <dt>What the land is painted with</dt>
            <dd>
              <ul className="land-key is-row">
                {LAND_KEY.map((c) => (
                  <li key={c.code}>
                    <i style={{ background: c.colour }} />
                    {c.name}
                  </li>
                ))}
              </ul>
              {SKIN.source} ({SKIN.date}), drawn on a grid of about 1.7 km.
            </dd>
          </div>
          <div>
            <dt>Heights</dt>
            <dd>
              {DEM_ATTRIBUTION}. The model draws them taller than real, so hills show. Its colours
              are shaded from the same heights on a grid of about 0.6 km.
            </dd>
          </div>
          <div>
            <dt>The sea and the countries round it</dt>
            <dd>
              {GROUND.source}, on a grid of {GROUND.resolution}. A backdrop, not a chart to sail by.
            </dd>
          </div>
          <div>
            <dt>Rain</dt>
            <dd>
              {RAIN.source} ({RAIN.date}). An average hides dry years.
            </dd>
          </div>
          <div>
            <dt>Soil</dt>
            <dd>
              {SOIL_PH.source} ({SOIL_PH.date}) and {SOIL_CLAY.source} ({SOIL_CLAY.date}). Modelled,
              not tested in the field.
            </dd>
          </div>
          <div>
            <dt>Boundaries</dt>
            <dd>
              Code for Germany ({DISTRICT_STATS.boundaries.date}), names updated to
              current official names.
            </dd>
          </div>
          <div>
            <dt>What the Land view adds</dt>
            <dd>
              Satellite picture: EOX, from Copernicus Sentinel data 2016 to 2017. Aerial
              photographs: NGI, by way of Esri South Africa, dates vary. Farm boundaries: the
              Surveyor-General’s cadastre, exact matches only. Close up,{" "}
              {INFRA_SOURCES.map((s) => `${s.name.toLowerCase()}: ${s.credit}, updated ${shortDate(s.updated)}`).join("; ")}.
            </dd>
          </div>
          <div>
            <dt>State farm adverts</dt>
            <dd>
              Read from the department’s own notices, checked {shortDate(NOTICE_CHECKED)}. A pin
              marks a district, not a farm.{" "}
              <a className="link" href={NOTICE_INDEX} target="_blank" rel="noreferrer">
                The department’s notices <IconArrowOut />
              </a>
            </dd>
          </div>
          <div>
            <dt>Offices, rules and figures</dt>
            <dd>
              {SOURCE_NOTE} Reviewed {shortDate(CONTENT_REVIEWED)}.
            </dd>
          </div>
        </dl>
        <p className="care">
          Nothing here is an offer of land. Confirm a farm, its boundary and its closing date with
          the department before you apply.
        </p>
        <LiveStatus
          dataset={live.dataset}
          state={live.state}
          changed={live.changed}
          lastCheckedAt={live.lastCheckedAt}
          onRefresh={live.refresh}
        />
      </div>
    </dialog>
  );
}
