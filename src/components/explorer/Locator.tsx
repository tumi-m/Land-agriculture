import { DISTRICTS_BY_PROVINCE, MAP_HEIGHT, MAP_WIDTH, PROVINCE_SHAPES, cachedPath } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";

/** Where this place sits in the country, once it has been lifted out of it. */
export default function Locator({
  province,
  district,
}: {
  province: ProvinceCode;
  district: string | null;
}) {
  const inside = district
    ? DISTRICTS_BY_PROVINCE[province].find((d) => d.id === district)
    : null;
  return (
    <svg className="locator" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
      {PROVINCE_SHAPES.map((p) => (
        <path
          key={p.code}
          d={cachedPath(p.code, p.geometry)}
          className={p.code === province ? (inside ? "is-near" : "is-here") : undefined}
        />
      ))}
      {inside && <path className="is-here" d={cachedPath(inside.id, inside.geometry)} />}
    </svg>
  );
}
