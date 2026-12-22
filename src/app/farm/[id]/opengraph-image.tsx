/**
 * The image a farm's link unfurls into, in a chat most of all: the farm named
 * on the water beside its province, with the closing date and the source.
 */
import { ImageResponse } from "next/og";
import { FARM_NOTICES, NOTICE_CHECKED } from "@/content/farm-notices";
import { PROVINCES } from "@/content/provinces";
import { PAGE } from "@/design/ramps";
import { districtsOf, farmMap } from "@/lib/farm-place";
import { hectares, sastDate, shortDate } from "@/lib/format";
import { shortDistrict } from "@/lib/geo";
import { SHARE_SIZE, shareFonts } from "../../share-card";

export const alt = "A state farm advertised for lease, and the district it is in.";
export const size = SHARE_SIZE;
export const contentType = "image/png";
export const dynamicParams = false;
export const generateStaticParams = () => FARM_NOTICES.map(({ id }) => ({ id }));

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notice = FARM_NOTICES.find((n) => n.id === id)!;
  const map = farmMap(notice);
  const scale = Math.min(500 / map.width, 510 / map.height);
  const where = [...districtsOf(notice).map((d) => shortDistrict(d.name)), PROVINCES[notice.province].name];
  const fontSize = notice.name.length > 48 ? 44 : notice.name.length > 24 ? 56 : 76;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "48px 60px",
          background: PAGE.sea,
          color: PAGE.ink,
          fontFamily: "Text",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 540, height: "100%" }}>
          <div style={{ fontFamily: "Letter", fontSize: 27 }}>Asbonge Land Locator</div>
          <div style={{ marginTop: 44, fontSize: 27 }}>{where.join(", ")}</div>
          <div style={{ marginTop: 8, fontFamily: "Letter", fontSize, lineHeight: 1.02, letterSpacing: -1 }}>
            {notice.name}
          </div>
          <div style={{ marginTop: 24, fontSize: 32, lineHeight: 1.3 }}>
            {`${hectares(notice.hectares).replace(/\u202f/g, "\u00a0")} ha. ${notice.use}`}
          </div>
          <div style={{ display: "flex", flexGrow: 1 }} />
          <div style={{ fontFamily: "Letter", fontSize: 30 }}>{`Closing date ${sastDate(notice.closes)}`}</div>
          <div style={{ marginTop: 6, fontSize: 16 }}>
            {`Department of Land Reform and Rural Development notice, read ${shortDate(notice.checkedAt ?? NOTICE_CHECKED).replace(/ /g, "\u00a0")}`}
          </div>
        </div>
        <svg width={map.width * scale} height={map.height * scale} viewBox={`0 0 ${map.width} ${map.height}`}>
          {map.districts.map((d) => (
            <path key={d.id} d={d.d} fill={d.here ? PAGE.ink : PAGE.paper} stroke={PAGE.sea} strokeWidth={2} />
          ))}
          {map.pin && (
            <circle cx={map.pin[0]} cy={map.pin[1]} r={10} fill={PAGE.state} stroke={PAGE.paper} strokeWidth={3} />
          )}
        </svg>
      </div>
    ),
    { ...SHARE_SIZE, fonts: await shareFonts() },
  );
}
