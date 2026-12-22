import Link from "next/link";
import { FARM_NOTICES, NOTICE_CHECKED, type FarmNotice } from "@/content/farm-notices";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import STATS from "@/data/district-stats.json";
import { districtStats, landCover, phBand, readPh, readRain } from "@/lib/district-data";
import { noticeInDistrict } from "@/lib/exploded-map";
import { group, hectares, plural, sastDate, shortDate } from "@/lib/format";
import { DISTRICTS_BY_PROVINCE, type DistrictShape } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";
import ProvinceShape from "./ProvinceShape";

/**
 * The whole explorer as text: every province, every district, what the
 * model's slices measure there, and the lease notices in it. No WebGL, no
 * mouse, no script needed to read it; each row links into the 3D model for
 * anyone who can use that too.
 */

const ALL = Object.values(STATS.districts);
/** One district's record for each measure, to read its source and date from. */
const first = <K extends keyof (typeof ALL)[number]>(key: K) => ALL.find((d) => d[key])?.[key];
const AREA = first("areaKm2") as { source: string; date: string } | undefined;
const RAIN = first("rain") as { source: string; date: string; resolution: string } | undefined;
const PH = first("soilPh") as { source: string; date: string; resolution: string } | undefined;
const COVER = first("landCover") as { source: string; date: string; resolution: string } | undefined;

const NOT_RECORDED = "Not recorded";
const placed = (n: FarmNotice) => Object.values(DISTRICTS_BY_PROVINCE).some((ds) => ds.some((d) => noticeInDistrict(n, d)));

/**
 * The column heads. On a phone each row stands on its own and every cell
 * carries its own head, so the two are written once, here.
 */
const HEADS = {
  area: "Area, km²",
  rain: "Rainfall, mm/year",
  ph: "Soil pH",
  cover: "Main land cover",
  notices: "Lease notices",
};

/** Straight to a province: its outline, its name, how many districts. Other pages
    pass the outline's address as `base`. */
export function ProvinceIndex({ base = "" }: { base?: string }) {
  return (
    <nav aria-label="Provinces" className="province-index">
      <ul>
        {PROVINCE_ORDER.map((code) => (
          <li key={code}>
            <a href={`${base}#outline-${code}`}>
              <ProvinceShape code={code} />
              <span>
                <b>{PROVINCES[code].name}</b>
                <small>{DISTRICTS_BY_PROVINCE[code].length}{" "}
                  {plural(DISTRICTS_BY_PROVINCE[code].length, "district")}</small>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Sources() {
  const rows: [string, string][] = [
    [
      "Districts and area",
      `Code for Germany, ${STATS.boundaries.date}, names updated to current official names${
        AREA ? "; area measured on those boundaries" : ""
      }`,
    ],
    ["Rainfall", RAIN ? `${RAIN.source}, ${RAIN.date}, ${RAIN.resolution}` : NOT_RECORDED],
    ["Soil pH", PH ? `${PH.source.replace(" × 10 (phh2o)", ", measured in water")}, ${PH.date}, ${PH.resolution}` : NOT_RECORDED],
    ["Main land cover", COVER ? `${COVER.source}, ${COVER.date}, ${COVER.resolution}` : NOT_RECORDED],
    ["Lease notices", `DLRRD 2026 state farm lease adverts, reviewed ${shortDate(NOTICE_CHECKED)}`],
  ];
  return (
    <dl className="outline-sources">
      {rows.map(([what, where]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{where}</dd>
        </div>
      ))}
    </dl>
  );
}

function Notices({ notices, withProvince = false }: { notices: FarmNotice[]; withProvince?: boolean }) {
  return (
    <ul className="outline-notices">
      {notices.map((n) => (
        <li key={n.id}>
          <Link className="link" href={`/?at=notice:${n.id}&view=land`}>
            {n.name}
          </Link>
          <small>
            {withProvince && `${PROVINCES[n.province].name}. `}
            {n.use}, {hectares(n.hectares)} ha.{" "}
            <span>Closing date {sastDate(n.closes)}</span>
          </small>
        </li>
      ))}
    </ul>
  );
}

function DistrictRow({ code, district }: { code: ProvinceCode; district: DistrictShape }) {
  const stats = districtStats(district.id);
  const rain = stats ? readRain(stats) : null;
  const ph = stats ? readPh(stats) : null;
  const area = stats?.areaKm2?.value ?? null;
  const [main] = landCover(district.id);
  const notices = FARM_NOTICES.filter((n) => noticeInDistrict(n, district));
  return (
    <tr role="row">
      <th scope="row" role="rowheader">
        <Link className="link" href={`/?at=district:${code}:${district.id}`}>
          {district.name}
        </Link>
      </th>
      <td role="cell" data-head={HEADS.area} className="outline-num">
        {area === null ? NOT_RECORDED : group(Math.round(area))}
      </td>
      <td role="cell" data-head={HEADS.rain} className="outline-num">
        {rain === null ? NOT_RECORDED : group(Math.round(rain))}
      </td>
      <td role="cell" data-head={HEADS.ph} className="outline-ph">
        {ph === null ? NOT_RECORDED : `${ph.toFixed(1)} · ${phBand(ph)}`}
      </td>
      <td role="cell" data-head={HEADS.cover}>
        {main ? `${main.name} · ${Math.round(main.share * 100)}%` : NOT_RECORDED}
      </td>
      <td role="cell" data-head={HEADS.notices} className="outline-wide">
        {notices.length ? <Notices notices={notices} /> : "None reviewed"}
      </td>
    </tr>
  );
}

export default function Outline() {
  const awaiting = FARM_NOTICES.filter((n) => !placed(n));
  return (
    <>
      <section aria-labelledby="outline-sources" className="page-section">
        <h2 id="outline-sources">Where the figures come from</h2>
        <Sources />
        <p className="care outline-limit">
          A district&rsquo;s average hides the range inside it. A notice is
          listed under its district, which is not where the farm itself is.
        </p>
      </section>

      {PROVINCE_ORDER.map((code) => (
        <section key={code} aria-labelledby={`outline-${code}`} className="page-section">
          <div className="outline-head">
            <h2 id={`outline-${code}`}>{PROVINCES[code].name}</h2>
            <Link href={`/?at=province:${code}`} className="link">
              Open in the 3D model<span className="sr-only">: {PROVINCES[code].name}</span>
            </Link>
          </div>
          {/* Roles are written out because phones lay the rows out as blocks,
              and a browser then stops treating them as a table. */}
          <table role="table" className="outline-table">
            <caption className="sr-only">
              Districts of {PROVINCES[code].name}: area, rainfall, soil pH, main land cover and
              reviewed lease notices.
            </caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">District</th>
                <th scope="col" role="columnheader" className="outline-num">{HEADS.area}</th>
                <th scope="col" role="columnheader" className="outline-num">{HEADS.rain}</th>
                <th scope="col" role="columnheader" className="outline-ph">{HEADS.ph}</th>
                <th scope="col" role="columnheader">{HEADS.cover}</th>
                <th scope="col" role="columnheader">{HEADS.notices}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {DISTRICTS_BY_PROVINCE[code].map((d) => (
                <DistrictRow key={d.id} code={code} district={d} />
              ))}
            </tbody>
          </table>
        </section>
      ))}

      {awaiting.length > 0 && (
        <section aria-labelledby="outline-awaiting" className="page-section">
          <h2 id="outline-awaiting">Notices awaiting their district</h2>
          <Notices notices={awaiting} withProvince />
        </section>
      )}
    </>
  );
}
