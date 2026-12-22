import { PROVINCES } from "@/content/provinces";
import type { FarmNotice } from "@/content/farm-notices";
import { parcelFor } from "@/lib/cadastre";
import { farmMap } from "@/lib/farm-place";
import { shortDistrict, type DistrictShape } from "@/lib/geo";

/** The farm's province, with the district its notice puts it in inked. */
export default function FarmMap({ notice, districts }: { notice: FarmNotice; districts: DistrictShape[] }) {
  const map = farmMap(notice);
  const province = PROVINCES[notice.province].name;
  const names = districts.map((d) => shortDistrict(d.name)).join(" and ");
  return (
    <figure className="farm-map">
      <svg
        viewBox={`0 0 ${map.width} ${map.height}`}
        role="img"
        aria-label={names ? `Map of ${province} with ${names} marked` : `Map of ${province}`}
      >
        {map.districts.map((d) => (
          <path key={d.id} d={d.d} className={d.here ? "is-here" : undefined} />
        ))}
        {map.pin && <circle cx={map.pin[0]} cy={map.pin[1]} r={9} />}
      </svg>
      <figcaption>
        {parcelFor(notice.id)
          ? "The pin is a parcel matched by its name and number. The leased area may differ, so confirm it with the department."
          : map.pin
          ? "The pin is the point the notice prints. It is not the farm’s boundary."
          : names
            ? `The farm is in ${names}. The notice does not give its exact position.`
            : "The notice does not say which district the farm is in."}
      </figcaption>
    </figure>
  );
}
