import type { Metadata } from "next";
import Outline, { ProvinceIndex } from "@/components/Outline";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CONTENT_REVIEWED, SOURCE_NOTE } from "@/content/meta";
import { shortDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Outline | Asbonge Land Locator",
  description:
    "Every South African province and district as text: area, rainfall, soil pH, main land cover and the reviewed state farm lease notices, each with its source and date.",
};

export default function OutlinePage() {
  return (
    <div className="page">
      <SiteHeader current="outline" />
      <main id="main">
        <div className="page-head">
          <div>
            <h1>The land, as text</h1>
            <p>
              Every province and district, what each one measures, and the
              state farm lease notices we have read there. These are the same
              facts as the 3D model, as tables you can read with a keyboard or
              a screen reader.
            </p>
          </div>
          <ProvinceIndex />
        </div>
        <div className="page-sheet">
          <Outline />
        </div>
      </main>
      <SiteFooter>
        <p>{SOURCE_NOTE}</p>
        <p>Reviewed {shortDate(CONTENT_REVIEWED)}. Nothing here is an offer.</p>
      </SiteFooter>
    </div>
  );
}
