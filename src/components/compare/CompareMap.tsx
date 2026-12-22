import type { CSSProperties } from "react";
import { STAGE } from "@/design/ramps";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import { cx } from "@/lib/format";
import {
  ESWATINI,
  LESOTHO,
  PROVINCE_BOXES,
  PROVINCE_SHAPES,
  cachedPath,
  project,
} from "@/lib/geo";
import { valueOf, type Metric } from "@/lib/land-metrics";
import type { ProvinceCode } from "@/lib/types";
import { shadeOf } from "./shade";

const boxes = PROVINCE_ORDER.map((code) => PROVINCE_BOXES[code]);
/** Room for the outline of a coast that touches the edge. */
const EDGE = 5;
const X = Math.min(...boxes.map((b) => b.x)) - EDGE;
const Y = Math.min(...boxes.map((b) => b.y)) - EDGE;
const WIDTH = Math.max(...boxes.map((b) => b.x + b.width)) + EDGE - X;
const HEIGHT = Math.max(...boxes.map((b) => b.y + b.height)) + EDGE - Y;

/**
 * Where each name sits, by lon/lat. The relief model's own positions keep
 * clear of its pins; here a name only has to sit well inside its province.
 */
const NAMES_AT: Record<ProvinceCode, [number, number]> = {
  NC: [21.4, -30.1],
  WC: [20.9, -33.2],
  EC: [26.4, -32.1],
  FS: [26.45, -28.85],
  NW: [24.75, -26.4],
  LP: [29.3, -23.75],
  GP: [28.1, -25.9],
  MP: [30.45, -25.6],
  KZN: [30.75, -28.35],
};

/** A lon/lat as a share of the map's box, for lettering set over it. */
const placed = (at: [number, number]) => {
  const [x, y] = project(at);
  return { left: `${((x - X) / WIDTH) * 100}%`, top: `${((y - Y) / HEIGHT) * 100}%` };
};

/** Wound the way d3 expects, or it fills everything except the country. */
const wound = ({ coordinates }: GeoJSON.Polygon): GeoJSON.Polygon => ({
  type: "Polygon",
  coordinates: coordinates.map((ring) => [...ring].reverse()),
});
const ABROAD = [
  { name: "Lesotho", at: [28.25, -29.6], d: cachedPath("lesotho-flat", wound(LESOTHO)) },
  { name: "Eswatini", at: [31.45, -26.5], d: cachedPath("eswatini-flat", wound(ESWATINI)) },
] satisfies { name: string; at: [number, number]; d: string | null }[];

/**
 * The figures laid on the country, flat. Everything here is also in the
 * ranked list, which is what a keyboard and a screen reader use, so the map
 * is a second way in for a pointer and is hidden from the rest.
 */
export default function CompareMap({
  metric,
  most,
  pointed,
  selected,
  onPoint,
  onSelect,
}: {
  metric: Metric;
  most: number;
  pointed: ProvinceCode | null;
  selected: ProvinceCode | null;
  onPoint: (code: ProvinceCode | null) => void;
  onSelect: (code: ProvinceCode) => void;
}) {
  // An outline is only whole when its province is painted after its neighbours.
  const lift = (code: ProvinceCode) => (code === pointed ? 2 : code === selected ? 1 : 0);
  const shapes = [...PROVINCE_SHAPES].sort((a, b) => lift(a.code) - lift(b.code));
  const missing = PROVINCE_ORDER.some((code) => valueOf(code, metric) === null);
  return (
    <div className="compare-map" aria-hidden="true">
      <div className="compare-land" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
        <svg viewBox={`${X} ${Y} ${WIDTH} ${HEIGHT}`}>
          <defs>
            <pattern
              id="compare-missing"
              width="14"
              height="14"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="14" height="14" />
              <path d="M0 0V14" />
            </pattern>
          </defs>
          {ABROAD.map(({ name, d }) => (
            <path
              key={name}
              className="compare-abroad"
              d={d}
              style={{ "--day": STAGE.light.veil, "--night": STAGE.dark.veil } as CSSProperties}
            />
          ))}
          {shapes.map(({ code, geometry }) => {
            const value = valueOf(code, metric);
            return (
              <path
                key={code}
                d={cachedPath(`province-${code}`, geometry)}
                className={cx(
                  "compare-area",
                  value === null && "is-missing",
                  pointed === code && "is-pointed",
                  selected === code && "is-selected",
                )}
                style={value === null ? undefined : shadeOf(value, most)}
                onPointerEnter={(e) => e.pointerType === "mouse" && onPoint(code)}
                onPointerLeave={() => onPoint(null)}
                onClick={() => onSelect(code)}
              />
            );
          })}
        </svg>
        {ABROAD.map(({ name, at }) => (
          <span key={name} className="compare-name is-abroad" style={placed(at)}>
            {name}
          </span>
        ))}
        {PROVINCE_ORDER.map((code) => (
          <span
            key={code}
            className={cx("compare-name", selected === code && "is-selected")}
            style={placed(NAMES_AT[code])}
          >
            {PROVINCES[code].name}
          </span>
        ))}
      </div>
      <p className="compare-key">
        Each province has the colour of its bar.
        {missing && (
          <span>
            <svg viewBox="0 0 66 42">
              <rect width="66" height="42" fill="url(#compare-missing)" />
            </svg>
            Not recorded
          </span>
        )}
      </p>
    </div>
  );
}
