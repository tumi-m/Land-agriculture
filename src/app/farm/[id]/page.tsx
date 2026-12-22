import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FarmMap from "@/components/FarmMap";
import ShareButton, { PrintButton } from "@/components/ShareButton";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { Reviewed } from "@/components/guide/parts";
import { IconArrowOut } from "@/components/ui/icons";
import { FARM_NOTICES, NOTICE_CHECKED, noticeUrl, type FarmNotice } from "@/content/farm-notices";
import { DOCUMENTS, RESIDENCE_RULE, SUBMISSION_RULE } from "@/content/process";
import { PROVINCES } from "@/content/provinces";
import { decisionRange, stageDates } from "@/lib/decision";
import { districtStats, landCover, phBand, readPh, readRain } from "@/lib/district-data";
import { districtsOf, placedNote } from "@/lib/farm-place";
import { cx, decimal, group, hectares, sastDate, shortDate } from "@/lib/format";
import { shortDistrict, type DistrictShape } from "@/lib/geo";
import Closing from "./Closing";

type Props = { params: Promise<{ id: string }> };

const farm = (id: string) => FARM_NOTICES.find((n) => n.id === id);

/** Every reviewed advert has a page; any other address is not found. */
export const dynamicParams = false;
export const generateStaticParams = () => FARM_NOTICES.map(({ id }) => ({ id }));

const inWords = (n: FarmNotice) =>
  `${hectares(n.hectares)} ha of state farmland in ${PROVINCES[n.province].name}, advertised for lease. ${n.use}. Closing date ${sastDate(n.closes)}.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const notice = farm((await params).id);
  if (!notice) return {};
  const title = `${notice.name} | Asbonge Land Locator`;
  const description = inWords(notice);
  return { title, description, openGraph: { title, description, type: "article" } };
}

export default async function FarmPage({ params }: Props) {
  const notice = farm((await params).id);
  if (!notice) notFound();
  const districts = districtsOf(notice);
  const others = FARM_NOTICES.filter((n) => n.id !== notice.id && n.province === notice.province);
  const province = PROVINCES[notice.province].name;
  return (
    <div className="page farm">
      <SiteHeader current="farm" province={notice.province} />
      <main id="main">
        <div className="page-head farm-head">
          <div>
            <p className="farm-where">
              {districts.length > 0 && `${districts.map((d) => shortDistrict(d.name)).join(" and ")}, `}
              {province}
            </p>
            <h1 className={cx(notice.name.length > 32 && "is-long")}>{notice.name}</h1>
            <p className="farm-size">
              <b className="num">{decimal(notice.hectares, 4)} ha</b> {notice.use}
            </p>
            <Closing notice={notice} />
          </div>
          <FarmMap notice={notice} districts={districts} />
        </div>

        <div className="page-sheet farm-sheet">
          <aside className="farm-act">
            <h2>Ask about this farm</h2>
            <a className="btn-solid num" href={`tel:${notice.phone}`}>
              Call {notice.contact}, {notice.phone}
            </a>
            <a className="btn" href={noticeUrl(notice)} target="_blank" rel="noreferrer">
              Read the official notice <IconArrowOut />
            </a>
            <Link className="btn" href={`/?at=notice:${notice.id}&view=land`}>
              See the area on the map
            </Link>
            <div className="farm-send">
              <ShareButton title={notice.name} text={inWords(notice)} />
              <PrintButton />
            </div>
          </aside>

          <div className="farm-read">
            <section className="page-section" aria-labelledby="states">
              <h2 id="states">What the notice states</h2>
              <ul className="land-points">
                {notice.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <dl className="farm-facts">
                <div>
                  <dt>Who it is for</dt>
                  <dd>{notice.priority}</dd>
                </div>
                <div>
                  <dt>Municipality</dt>
                  <dd>{notice.municipality}</dd>
                </div>
                <div>
                  <dt>Property</dt>
                  <dd>{notice.reference}</dd>
                </div>
              </dl>
              <p>
                It is a lease from the state, not a sale. The notice lists who qualifies, the
                documents and the offices to hand them in at.
              </p>
              <p className="source-note">
                Department of Land Reform and Rural Development notice, read{" "}
                {shortDate(notice.checkedAt ?? NOTICE_CHECKED)}.
              </p>
            </section>

            <Decision closes={notice.closes} />

            <section className="page-section" aria-labelledby="around">
              <h2 id="around">The district around it</h2>
              {districts.length > 0 ? (
                <>
                  <p>
                    Averages for the whole district. The farm itself may be wetter, drier or on
                    different soil.
                  </p>
                  {districts.map((d) => (
                    <District key={d.id} district={d} named={districts.length > 1} />
                  ))}
                </>
              ) : (
                <p>
                  No district is confirmed for this farm, so there are no figures for the land
                  around it.
                </p>
              )}
              {placedNote(notice) && <p>{placedNote(notice)}</p>}
            </section>

            <section className="page-section" aria-labelledby="take">
              <h2 id="take">What to hand in</h2>
              <ul className="farm-list">
                {DOCUMENTS.filter((d) => d.appliesTo === "everyone").map((d) => (
                  <li key={d.label}>{d.label}</li>
                ))}
              </ul>
              <h3>If a company, trust or co-operative applies</h3>
              <ul className="farm-list">
                {DOCUMENTS.filter((d) => d.appliesTo === "entity").map((d) => (
                  <li key={d.label}>
                    {d.label}
                    {d.note && <small>{d.note}</small>}
                  </li>
                ))}
              </ul>
              <p>{SUBMISSION_RULE}</p>
              <p>{RESIDENCE_RULE}</p>
              <Reviewed source="State land lease policy" />
              <p className="farm-more">
                <Link className="link" href={`/guide?province=${notice.province}#route`}>
                  Find your own route and office
                </Link>
              </p>
            </section>

            {others.length > 0 && (
              <section className="page-section farm-others" aria-labelledby="others">
                <h2 id="others">Other adverts in {province}</h2>
                <ul className="outline-notices">
                  {others.map((n) => (
                    <li key={n.id}>
                      <Link className="link" href={`/farm/${n.id}`}>
                        {n.name}
                      </Link>
                      <small>
                        {n.use}, {hectares(n.hectares)} ha.{" "}
                        <span>Closing date {sastDate(n.closes)}</span>
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </main>
      <SiteFooter>
        <p>Nothing here is an offer. The department&rsquo;s own notice is the one that counts.</p>
      </SiteFooter>
    </div>
  );
}

/** The committees an application goes to, on this advert's own calendar. */
function Decision({ closes }: { closes: string }) {
  const { decided, signed } = decisionRange(closes);
  const stages = stageDates(closes);
  return (
    <section className="page-section" aria-labelledby="decision">
      <h2 id="decision">Decision dates, estimated</h2>
      <p className="farm-range">
        Between <b>{sastDate(decided)}</b> and <b>{sastDate(signed)}</b>
      </p>
      <p>Counted from the closing day. An estimate from typical committee timings. Not a promise.</p>
      <ol className="farm-stages">
        {stages.map(({ stage, ends }, i) => (
          <li key={stage.id}>
            <span className="num">
              {i > 0 && "By about "}
              {sastDate(ends)}
            </span>
            <span>
              <b>{stage.name}</b>
              <small>{stage.actor}</small>
            </span>
          </li>
        ))}
      </ol>
      <Reviewed source="Approximate stage durations from state land lease policy" />
    </section>
  );
}

const NOT_RECORDED = "Not recorded";

function District({ district, named }: { district: DistrictShape; named: boolean }) {
  const stats = districtStats(district.id);
  const rain = stats && readRain(stats);
  const ph = stats && readPh(stats);
  const [cover] = landCover(district.id);
  const from = (s?: { source: string; date?: string; resolution?: string } | null) =>
    s ? [s.source.replace(" × 10 (phh2o)", ", measured in water"), s.date, s.resolution].filter(Boolean).join(", ") : null;
  const rows: [string, string, string | null][] = [
    ["Rain in a year", rain == null ? NOT_RECORDED : `${group(Math.round(rain))} mm`, from(stats?.rain)],
    ["Soil pH", ph == null ? NOT_RECORDED : `${ph.toFixed(1)}, ${phBand(ph)}`, from(stats?.soilPh)],
    [
      "Main land cover",
      cover ? `${cover.name}, ${Math.round(cover.share * 100)}%` : NOT_RECORDED,
      from(stats?.landCover),
    ],
  ];
  return (
    <>
      {named && <h3>{district.name}</h3>}
      <dl className="farm-facts is-figures">
        {rows.map(([what, value, source]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{value}</dd>
            {source && <dd className="source-note">{source}</dd>}
          </div>
        ))}
      </dl>
    </>
  );
}
