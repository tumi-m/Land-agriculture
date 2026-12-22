import type { Metadata } from "next";
import Link from "next/link";
import { ProvinceIndex } from "@/components/Outline";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Page not found | Asbonge Land Locator" };

export default function NotFound() {
  return (
    <div className="page">
      <SiteHeader current="explore" />
      <main id="main">
        <div className="page-head">
          <div>
            <h1>There is no page here</h1>
            <p>The link may be old or mistyped. Start from the map, or read a province as text.</p>
            <div className="panel-actions">
              <Link className="btn-solid" href="/">
                Explore the land
              </Link>
            </div>
          </div>
          <ProvinceIndex base="/outline" />
        </div>
      </main>
    </div>
  );
}
