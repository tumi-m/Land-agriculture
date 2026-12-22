import { PROVINCE_SHAPES, projectedRings } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";

const SIZE = 100;

/**
 * Each province fitted to the same square, on whole units. It is shown at
 * thumbnail size, so points that round to the same place are dropped: the
 * nine outlines together stay a few kilobytes of markup.
 */
const OUTLINES = Object.fromEntries(
  PROVINCE_SHAPES.map(({ code, geometry }) => {
    const rings = projectedRings(geometry).map((polygon) => polygon.outer);
    const xs = rings.flat().map(([x]) => x);
    const ys = rings.flat().map(([, y]) => y);
    const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = SIZE / Math.max(right - left, high - low);
    const fit = ([x, y]: [number, number]) =>
      `${Math.round((x - (left + right) / 2) * scale + SIZE / 2)} ${Math.round(((low + high) / 2 - y) * scale + SIZE / 2)}`;
    const d = rings
      .map((ring) => ring.map(fit).filter((point, i, all) => point !== all[i - 1]))
      .map((points) => `M${points.join("L")}Z`)
      .join("");
    return [code, d];
  }),
) as Record<ProvinceCode, string>;

/** A province's outline beside its name. The name does the talking. */
export default function ProvinceShape({ code }: { code: ProvinceCode }) {
  return (
    <svg className="province-shape" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" focusable="false">
      <path d={OUTLINES[code]} />
    </svg>
  );
}
