"use client";

import ParcelCard from "./ParcelCard";
import AdvertAnswer from "./explorer/AdvertAnswer";
import GovernmentNotices from "./GovernmentNotices";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import { PROVINCES } from "@/content/provinces";
import type { FarmNotice } from "@/content/farm-notices";
import { noticesForDistrict } from "@/lib/exploded-map";
import { group, plural } from "@/lib/format";
import type { Listing, ProvinceCode } from "@/lib/types";
import { useExplorer } from "@/state/explorer";

const short = (name: string) => name.replace(/ (District|Metro)$/, "");

/**
 * A province, in the order a farmer needs it: is there state land to apply
 * for, which district, who takes the application, and then what is farmed
 * there and what has been released before. Read inside a Panel.
 */
export default function ProvincePanel({
  code,
  district,
  onSelectDistrict,
  notices,
  adverts,
  hasFeed,
  onNotice,
  onOpenOffices,
}: {
  code: ProvinceCode;
  district: string | null;
  onSelectDistrict: (id: string | null) => void;
  /** The state farm adverts reviewed for this province. */
  notices: FarmNotice[];
  /** The connected feed's own adverts, when there is one. */
  adverts: Listing[];
  hasFeed: boolean;
  onNotice: (notice: FarmNotice) => void;
  onOpenOffices: () => void;
}) {
  const openIds = useExplorer((s) => s.openIds);
  const toggleOpen = useExplorer((s) => s.toggleOpen);
  const p = PROVINCES[code];
  const districts = DISTRICTS_BY_PROVINCE[code];
  return (
    <div className="province">
      <section>
        <AdvertAnswer notices={notices} />
      </section>

      <section>
        <h3>
          {districts.length} {plural(districts.length, "district")}
        </h3>
        <ul className="rows">
          {districts.map((d) => {
            const on = district === d.id;
            const count = noticesForDistrict(code, d.id).length;
            return (
              <li key={d.id}>
                <button
                  type="button"
                  className="row"
                  onClick={() => onSelectDistrict(on ? null : d.id)}
                  aria-pressed={on}
                >
                  <span>{short(d.name)}</span>
                  <small>{count ? `${count} ${plural(count, "advert")}` : ""}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3>Where to apply</h3>
        <p>{p.pssc.address}</p>
        <p className="phones">
          {p.pssc.phones.map((phone) => (
            <a key={phone} className="btn num" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
              {phone}
            </a>
          ))}
        </p>
        <ul className="officials">
          {p.pssc.officials.map((o) => (
            <li key={o.name + o.role}>
              <b>{o.name}</b>
              <small>{o.role}</small>
              {o.phone && <span className="num">{o.phone}</span>}
              {o.email && (
                <a className="link" href={`mailto:${o.email}`}>
                  {o.email}
                </a>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className="btn" onClick={onOpenOffices}>
          Both departments and what they handle
        </button>
      </section>

      <section>
        <h3>State farm adverts</h3>
        <GovernmentNotices notices={notices} onSelect={onNotice} />
        {adverts.length === 0 ? (
          <p className="adverts-note">
            {hasFeed
              ? "No adverts are currently included for this province in the connected feed."
              : "No advert feed is connected. Contact the office above for current farm notices and application dates."}
          </p>
        ) : (
          adverts.map((listing) => (
            <ParcelCard
              key={listing.id}
              listing={listing}
              open={openIds.has(listing.id)}
              onToggle={() => toggleOpen(listing.id)}
            />
          ))
        )}
      </section>

      <section>
        <h3>What is farmed</h3>
        <p>{p.systems}</p>
        <p className="chips">
          {p.commodities.map((c) => (
            <span key={c} className="chip">
              {c}
            </span>
          ))}
        </p>
      </section>

      <section>
        <h3>State land, looking back</h3>
        {district && (
          <p className="adverts-note">
            Province-wide figures · {p.name}. District-level figures are not available in this
            reference.
          </p>
        )}
        <dl className="place-figures">
          <Figure
            label="Advertised, October 2020"
            value={`${group(Math.max(0, p.advertised2020))} ha`}
          />
          <Figure
            label="Released, February 2020"
            value={p.released2020 === null ? "Not published" : `${group(p.released2020)} ha`}
          />
          <Figure
            label="State share of the land"
            value={p.stateLandSharePct === null ? "Not published" : `${p.stateLandSharePct}%`}
          />
        </dl>
        <p className="adverts-note">
          Two separate release rounds and a historical land audit, not current listings.
        </p>
      </section>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
