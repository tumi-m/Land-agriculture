"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { IconArrowRight } from "@/components/ui/icons";
import { CONTENT_REVIEWED } from "@/content/meta";
import { PROVINCES } from "@/content/provinces";
import { shortDate } from "@/lib/format";
import {
  METRIC_LIMITS,
  METRICS,
  amountOf,
  findingOf,
  rankProvinces,
  valueOf,
  type Metric,
} from "@/lib/land-metrics";
import type { ProvinceCode } from "@/lib/types";
import { prefersReducedMotion } from "@/lib/useTween";
import { useExplorer } from "@/state/explorer";
import CompareMap from "./CompareMap";
import { shadeOf } from "./shade";

const CHOICES = METRICS.map((m) => ({
  id: m.id,
  label: m.label,
  hint: `${m.unit}, ${METRIC_LIMITS[m.id].when ?? "undated"}`,
}));

/**
 * Which province has how much: the finding as the title, the nine provinces
 * ranked as bars, and the same figures on a flat map. A bar and its province
 * share one colour, so the bars are the map's key.
 */
export default function Compare({
  metric,
  onMetric,
  province,
  onProvince,
  onSources,
}: {
  metric: Metric;
  onMetric: (metric: Metric) => void;
  province: ProvinceCode | null;
  onProvince: (code: ProvinceCode | null) => void;
  onSources: () => void;
}) {
  const setView = useExplorer((s) => s.setView);
  const [pointed, setPointed] = useState<ProvinceCode | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const ranked = rankProvinces(metric);
  const most = valueOf(ranked[0], metric) ?? 0;
  const about = METRICS.find((m) => m.id === metric)!;

  // Where each bar stood before the figure changed, so it can travel to its
  // new rank and the reader sees who rose and who fell.
  const before = useRef<Map<string, number> | null>(null);
  const changeMetric = (next: Metric) => {
    before.current = new Map(rowsOf(list.current).map((li) => [li.dataset.code!, li.offsetTop]));
    onMetric(next);
  };
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || prefersReducedMotion()) return;
    for (const li of rowsOf(list.current)) {
      const moved = (from.get(li.dataset.code!) ?? li.offsetTop) - li.offsetTop;
      if (!moved) continue;
      li.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], {
        duration: 420,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
  }, [metric]);

  // On a phone the figures open below the map, out of sight of the finger
  // that asked for them.
  const fromMap = useRef(false);
  useEffect(() => {
    if (!fromMap.current) return;
    fromMap.current = false;
    rowsOf(list.current)
      .find((li) => li.dataset.code === province)
      ?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [province]);

  const toggle = (code: ProvinceCode) => onProvince(province === code ? null : code);

  return (
    <div className="compare">
      <div className="compare-lead">
        <div className="compare-title">
          <h1 aria-live="polite">{findingOf(metric)}</h1>
          <p>{about.note}</p>
        </div>
        <CompareMap
          metric={metric}
          most={most}
          pointed={pointed}
          selected={province}
          onPoint={setPointed}
          onSelect={(code) => {
            fromMap.current = true;
            toggle(code);
          }}
        />
      </div>

      <section className="plate compare-plate" aria-label="Provinces ranked">
        <Segmented
          label="Figure to compare"
          options={CHOICES}
          value={metric}
          onChange={changeMetric}
        />
        <ol ref={list} className="rows" role="list">
          {ranked.map((code) => {
            const value = valueOf(code, metric);
            const on = province === code;
            return (
              <li key={code} data-code={code}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={on}
                  data-pointed={pointed === code || undefined}
                  onClick={() => toggle(code)}
                  onPointerEnter={() => setPointed(code)}
                  onPointerLeave={() => setPointed(null)}
                  onFocus={() => setPointed(code)}
                  onBlur={() => setPointed(null)}
                >
                  <b>{PROVINCES[code].name}</b>
                  <span className="num" data-missing={value === null || undefined}>
                    {amountOf(code, metric)}
                  </span>
                  {value !== null && value > 0 && (
                    <i aria-hidden="true">
                      <i style={{ ...shadeOf(value, most), width: `${(value / most) * 100}%` }} />
                    </i>
                  )}
                </button>
                {on && <Figures code={code} onOpen={() => setView("model")} />}
              </li>
            );
          })}
        </ol>
        <div className="compare-source">
          <p>{METRIC_LIMITS[metric].limits}</p>
          <p>
            Source: South African government documents, reviewed {shortDate(CONTENT_REVIEWED)}.
          </p>
          <button type="button" className="link" onClick={onSources}>
            All sources
          </button>
        </div>
      </section>
    </div>
  );
}

const rowsOf = (list: HTMLOListElement | null) =>
  Array.from(list?.children ?? []) as HTMLLIElement[];

/** All three figures for the chosen province, and the way into it. */
function Figures({ code, onOpen }: { code: ProvinceCode; onOpen: () => void }) {
  const { name, releasedNote } = PROVINCES[code];
  return (
    <div className="compare-figures">
      <dl className="place-figures">
        {METRICS.map((m) => (
          <div key={m.id}>
            <dt>
              {m.label}, {METRIC_LIMITS[m.id].when ?? "undated"}
            </dt>
            <dd className="num">{amountOf(code, m.id)}</dd>
          </div>
        ))}
      </dl>
      {releasedNote && <p>{releasedNote}</p>}
      <button type="button" className="btn-solid" onClick={onOpen}>
        Open {name} in the model <IconArrowRight />
      </button>
    </div>
  );
}
