"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SourceNote } from "@/components/ui/SourceNote";
import { LAND_TINTS } from "@/design/ramps";
import { phBand } from "@/lib/district-data";
import { decimal, group, shortDate } from "@/lib/format";
import { INFRASTRUCTURE, type InfrastructureKind } from "@/lib/infrastructure";
import type { LonLat } from "@/lib/measure";
import { searchNearest, type Ask, type Search } from "@/lib/nearest";
import { clayBand, fetchSpot, SPOT_SQUARE, type Spot } from "@/lib/spot";
import LANDCOVER from "../../../public/data/layers/landcover.json";
import PH from "../../../public/data/layers/soil-ph.json";

const NOT_RECORDED = "Not recorded";

/** Runs `load` for a spot, and again when asked to. */
function useSpot<T>(at: LonLat, load: (at: LonLat, signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  const [lon, lat] = at;
  useEffect(() => {
    const controller = new AbortController();
    setState({});
    load([lon, lat], controller.signal)
      .then((data) => !controller.signal.aborted && setState({ data }))
      .catch(() => !controller.signal.aborted && setState({ failed: true }));
    return () => controller.abort();
  }, [lon, lat, load, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

function Retry({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="land-retry">
      <p>{children}</p>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** Land cover and soil, from the country-wide estimates. */
export function SoilAndCover({ at }: { at: LonLat }) {
  const { data, failed, retry } = useSpot(at, fetchSpot);
  return (
    <section>
      <h3>Soil and cover, estimated</h3>
      {failed ? (
        <Retry onRetry={retry}>The soil and land cover estimates did not load.</Retry>
      ) : !data ? (
        <p role="status">Reading the soil estimates…</p>
      ) : (
        <SoilFigures spot={data} />
      )}
    </section>
  );
}

export function SoilFigures({ spot }: { spot: Spot }) {
  const { cover, ph, clayPercent } = spot;
  return (
    <>
      <p className="spot-cover">
        {cover && <i aria-hidden="true" style={{ background: LAND_TINTS[cover.code] }} />}
        <span>
          Mostly covered by: <b>{cover?.name ?? NOT_RECORDED}</b>
        </span>
      </p>
      <SourceNote source={LANDCOVER.source} resolution={SPOT_SQUARE} date={`pictures from ${LANDCOVER.date}`} />
      <div className="dossier-stats">
        <div>
          <small>Soil pH</small>
          <strong>{ph === null ? NOT_RECORDED : ph.toFixed(1)}</strong>
          {ph !== null && <small>{phBand(ph)}</small>}
        </div>
        <div>
          <small>Clay in the soil</small>
          <strong>{clayPercent === null ? NOT_RECORDED : `${Math.round(clayPercent)}%`}</strong>
          {clayPercent !== null && <small>{clayBand(clayPercent)}</small>}
        </div>
      </div>
      <SourceNote
        source="SoilGrids 2.0, top 30 cm"
        resolution={SPOT_SQUARE}
        date={PH.date}
        note="A regional estimate from a model, not a soil test"
      />
    </>
  );
}

const KINDS: { kind: InfrastructureKind; label: string; none: string }[] = [
  { kind: "rivers", label: "Nearest river or stream", none: "No river or stream" },
  { kind: "dams", label: "Nearest dam or water body", none: "No dam or water body" },
  { kind: "power", label: "Nearest main power line", none: "No main power line" },
];

export function distance(metres: number): string {
  if (metres < 50) return "Under 50 m";
  if (metres < 1000) return `About ${group(Math.round(metres / 50) * 50)} m`;
  return `About ${decimal(metres / 1000, metres < 10_000 ? 1 : 0)} km`;
}

export function NearestLine({ kind, search }: { kind: InfrastructureKind; search: Search }) {
  const { none } = KINDS.find((k) => k.kind === kind)!;
  if (!search.found)
    return <>{`${none} mapped within ${decimal(search.beyond / 1000, 1)} km`}</>;
  const { metres, way, name, classification } = search.found;
  // The parser falls back to the source's own title where a feature has no name.
  const known = [name === INFRASTRUCTURE[kind].name ? "" : name, classification].filter(Boolean).join(", ");
  return (
    <>
      {way ? `${distance(metres)} to the ${way}` : "The spot is on it"}
      {!search.sure && ", or nearer: the source sent only part of its map"}
      {known && <small>{known}</small>}
    </>
  );
}

const load = (at: LonLat, signal: AbortSignal) => {
  const ask: Ask = async (kind, bounds) => {
    const response = await fetch(`/api/infrastructure?layer=${kind}&bbox=${bounds.join(",")}`, { signal });
    if (!response.ok) throw new Error("The source did not answer.");
    return response.json();
  };
  return Promise.allSettled(KINDS.map(({ kind }) => searchNearest(at, kind, ask)));
};

/** The nearest mapped river, dam and main power line. */
export function WaterAndPower({ at }: { at: LonLat }) {
  const { data, retry } = useSpot(at, load);
  const failed = data?.filter((r) => r.status === "rejected").length ?? 0;
  return (
    <section>
      <h3>Water and power nearby</h3>
      {!data ? (
        <p role="status">Looking for rivers, dams and power lines…</p>
      ) : failed === KINDS.length ? (
        <Retry onRetry={retry}>
          The river, dam and power line maps did not answer. This does not mean there are none here.
        </Retry>
      ) : (
        <>
          <dl className="land-facts">
            {KINDS.map(({ kind, label }, i) => {
              const result = data[i];
              return (
                <div key={kind}>
                  <dt>{label}</dt>
                  <dd>
                    {result.status === "fulfilled" ? (
                      <NearestLine kind={kind} search={result.value} />
                    ) : (
                      "The source did not answer"
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {failed > 0 && (
            <button type="button" className="btn" onClick={retry}>
              Try again
            </button>
          )}
          <p>
            In a straight line. A mapped river may be dry, and a mapped line is not a connection or
            a right to draw water.
          </p>
          {KINDS.map(({ kind }) => (
            <SourceNote
              key={kind}
              source={`${INFRASTRUCTURE[kind].name}: ${INFRASTRUCTURE[kind].credit}`}
              date={`updated ${shortDate(INFRASTRUCTURE[kind].updated)}`}
            />
          ))}
        </>
      )}
    </section>
  );
}
