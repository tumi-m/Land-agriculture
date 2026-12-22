"use client";

import { useEffect, useState } from "react";
import type { MapInspection } from "@/lib/map-selection";
import type { Climate } from "@/lib/climate";
import { sunSays, type GroundReading } from "@/lib/lie";
import {
  NOTICE_CHECKED,
  noticeStatus,
  noticeUrl,
  type FarmNotice,
} from "@/content/farm-notices";
import { CADASTRE_SOURCE, parcelFor } from "@/lib/cadastre";
import { cx, decimal, group, sastDateTime, shortDate } from "@/lib/format";
import { IconArrowOut } from "@/components/ui/icons";
import Panel from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { SourceNote } from "@/components/ui/SourceNote";
import FarmBudget from "./FarmBudget";

type Tab = "overview" | "climate" | "budget";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Land & access" },
  { id: "climate", label: "Climate & soil" },
  { id: "budget", label: "Capital & income" },
];

const degrees = (value: number, positive: string, negative: string) =>
  `${Math.abs(value).toFixed(4)}° ${value < 0 ? negative : positive}`;

/** One farm advert, or one spot on the ground: what is known, and what is not. */
export default function LandDossier({
  notice,
  point,
  ground,
  onClose,
}: {
  notice: FarmNotice | null;
  point: MapInspection | null;
  /** What the map last said of a spot, which may still be the one before. */
  ground: GroundReading | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>(notice || !point ? "overview" : "climate");
  return (
    <Panel
      id="land-panel"
      title={notice?.name ?? "This spot"}
      kicker={
        notice
          ? `${notice.municipality} · ${notice.district}`
          : point
            ? `${degrees(point.coordinates[1], "N", "S")}, ${degrees(point.coordinates[0], "E", "W")}`
            : undefined
      }
      closeLabel="Close land information"
      onClose={onClose}
    >
      <div className="layer-tabs">
        <Segmented label="Land information" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === "overview" && (
        <>
          {notice ? (
            <Advert notice={notice} />
          ) : (
            <p>No advert is linked to this spot. Choose one from the list to read it here.</p>
          )}
          <section>
            <h3>Check before you choose what to farm</h3>
            <ul className="land-points">
              <li>The lease boundary, what it permits, and how many hectares can be worked.</li>
              <li>Borehole yield, the water licence, electricity and access roads.</li>
              <li>What the buildings, fences and irrigation would cost to repair.</li>
              <li>Transport costs, buyers, labour and animal-health restrictions.</li>
            </ul>
          </section>
        </>
      )}
      {tab === "climate" && (
        <>
          {point ? (
            <>
              <LieOfTheLand
                elevation={point.elevation}
                ground={ground?.at.join() === point.coordinates.join() ? ground : null}
              />
              <ClimateProfile key={point.coordinates.join()} point={point} />
            </>
          ) : (
            <p className="care">
              This farm’s position is not known, so it has no climate figures. Tap the land to read
              the climate of a spot.
            </p>
          )}
          <SoilStillNeeded />
        </>
      )}
      {/* Kept while another tab is read, so figures typed in are not lost. */}
      <div hidden={tab !== "budget"}>
        <FarmBudget scope={notice?.name ?? "Selected location"} />
      </div>
    </Panel>
  );
}

function Advert({ notice }: { notice: FarmNotice }) {
  const parcel = parcelFor(notice.id);
  const closed = noticeStatus(notice) === "Closed";
  return (
    <>
      <section className="land-advert">
        <p className="figure num">
          {decimal(notice.hectares, 4)} <small>ha advertised</small>
        </p>
        <p>{notice.use}</p>
        <p className={cx("advert-status", closed && "is-past")}>
          {closed ? "Closed" : "Closes"} {sastDateTime(notice.closes)} SAST
        </p>
        {closed && (
          <p className="care">
            The closing date has passed. Whether the farm was let or will be advertised again is not
            confirmed. Ask the officer below before you prepare an application.
          </p>
        )}
        <p className="panel-actions">
          <a className="btn-solid num" href={`tel:${notice.phone}`}>
            Call {notice.contact}, {notice.phone}
          </a>
          <a className="btn" href={noticeUrl(notice)} target="_blank" rel="noreferrer">
            Read the official notice <IconArrowOut />
          </a>
        </p>
      </section>
      <section>
        <h3>What the notice states</h3>
        <ul className="land-points">
          {notice.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <dl className="land-facts">
          <div>
            <dt>Who it is for</dt>
            <dd>{notice.priority}</dd>
          </div>
          <div>
            <dt>Property</dt>
            <dd>{notice.reference}</dd>
          </div>
        </dl>
        <p>
          It is a lease from the state, not a sale. The notice lists who qualifies, the documents
          and the offices to hand them in at.
        </p>
        <p className="source-note">
          DLRRD notice, checked {shortDate(notice.checkedAt ?? NOTICE_CHECKED)}.
        </p>
      </section>
      <section>
        <h3>Where it is</h3>
        <p>
          {parcel
            ? "Cadastral parcel matched by farm name, number, portion, registration division and province. It is a reference boundary: confirm the current survey and lease extent with DLRRD."
            : notice.coordinates
              ? "Point from the notice itself. It locates the farm, not its boundary: the lease extent and the cadastral parcel still have to be confirmed with DLRRD."
              : "District location only. The farm’s position and boundary have not been matched yet. A tap on the map reads the spot you tapped, not this farm."}
        </p>
        {notice.placedBy && notice.placedBy !== "notice" && (
          <p className="adverts-note">
            {notice.placedBy === "coordinates"
              ? "The notice names no province or municipality. This farm sits in the district its printed coordinates fall inside."
              : notice.placedBy === "municipality"
                ? "The notice names no district. This is the district of the local municipality it does name."
                : "The notice names no district or municipality. Only the provincial office that takes the application is known."}
          </p>
        )}
        {parcel && (
          <>
            <p className="source-note">
              Mapped at {parcel.properties.gisHectares.toFixed(4)} ha; the notice says{" "}
              {notice.hectares} ha. Mapped and legal areas differ a little. This does not show who
              owns the land now. Checked {shortDate(parcel.properties.checkedAt)}.
            </p>
            <a className="link land-link" href={CADASTRE_SOURCE} target="_blank" rel="noreferrer">
              CSG cadastral data via DFFE <IconArrowOut />
            </a>
          </>
        )}
      </section>
    </>
  );
}

/** How high the spot is, how steep, and which way it faces. */
function LieOfTheLand({
  elevation,
  ground,
}: {
  elevation: number | null;
  ground: GroundReading | null;
}) {
  const height = ground?.elevation ?? elevation;
  const lie = ground?.lie;
  return (
    <section>
      <h3>The lie of the land</h3>
      <div className="dossier-stats">
        <div>
          <small>Above sea level</small>
          <strong>{height === null ? "Not read yet" : `${group(height)} m`}</strong>
        </div>
        {lie && (
          <div>
            <small>{lie.faces ? `Falls to the ${lie.faces}` : "Nearly flat"}</small>
            <strong>
              {lie.faces ? `${lie.slope < 10 ? decimal(lie.slope, 1) : group(lie.slope)}%` : "Under 2%"}
            </strong>
          </div>
        )}
      </div>
      {lie?.faces && (
        <p>
          That is about {group(lie.slope)} m down for every 100 m along. {sunSays(lie.faces)}
        </p>
      )}
      {height !== null && !lie && <p className="adverts-note">Zoom in closer to read how steep it is.</p>}
      {height !== null && (
        <SourceNote
          source="Heights: Mapzen, USGS and SRTM"
          resolution={lie ? `one about every ${group(lie.spacing)} m` : undefined}
          date="SRTM flown in 2000"
          note={lie ? "Terraces, dongas and banks smaller than that do not show" : undefined}
        />
      )}
    </section>
  );
}

function ClimateProfile({ point }: { point: MapInspection }) {
  const [data, setData] = useState<Climate | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [lon, lat] = point.coordinates;
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    fetch(`/api/climate?lon=${lon}&lat=${lat}`, { signal: controller.signal })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error);
        setData(body);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [lon, lat, attempt]);
  const wettest = Math.max(1, ...(data?.months.map((m) => m.rain ?? 0) ?? []));
  return (
    <section>
      <h3>Rain and growing conditions</h3>
      {error ? (
        <div role="alert" className="land-retry">
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <p role="status">Loading the climate of this spot…</p>
      ) : (
        <>
          <div className="dossier-stats">
            <div>
              <small>Rain in a year, estimated</small>
              <strong>{data.annualRain === null ? "Not recorded" : `${data.annualRain} mm`}</strong>
            </div>
            <div>
              <small>Average temperature</small>
              <strong>
                {data.meanTemperature === null
                  ? "Not recorded"
                  : `${data.meanTemperature.toFixed(1)} °C`}
              </strong>
            </div>
          </div>
          <p className="land-chart-title">
            <b>Rain by month, mm</b>
          </p>
          <div className="rain-chart" aria-hidden="true">
            {data.months.map((m) => (
              <div key={m.name}>
                <span className="num">{m.rain ?? "–"}</span>
                <i style={{ height: `${((m.rain ?? 0) / wettest) * 5}rem` }} />
                <small>{m.name.slice(0, 1)}</small>
              </div>
            ))}
          </div>
          <p className="source-note">
            {data.period}. Estimates for a wide grid square, not a weather station on the farm and
            not a forecast. Averages say nothing about flood, drought or frost.
          </p>
          <a className="link land-link" href={data.sourceUrl} target="_blank" rel="noreferrer">
            NASA POWER source data <IconArrowOut />
          </a>
          <details>
            <summary>Rain and temperature as a table</summary>
            <table className="land-table num">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Rain, mm</th>
                  <th scope="col">Average, °C</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((m) => (
                  <tr key={m.name}>
                    <th scope="row">{m.name}</th>
                    <td>{m.rain ?? "Not recorded"}</td>
                    <td>{m.temperature ?? "Not recorded"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}

function SoilStillNeeded() {
  return (
    <section>
      <h3>Soil still has to be tested</h3>
      <p>No tested soil results come with these notices, so no crop is scored as suitable here.</p>
      <ul className="land-points">
        <li>Test pH, texture, organic carbon, phosphorus, potassium and salinity.</li>
        <li>Check rooting depth, drainage, slope and erosion on each field.</li>
        <li>Confirm the irrigation water, and that it lasts through the dry season.</li>
      </ul>
      <a
        className="link land-link"
        href="https://www.isric.org/explore/soilgrids"
        target="_blank"
        rel="noreferrer"
      >
        About SoilGrids estimates <IconArrowOut />
      </a>
    </section>
  );
}
