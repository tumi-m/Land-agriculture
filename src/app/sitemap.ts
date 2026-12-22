import type { MetadataRoute } from "next";
import { FARM_NOTICES, NOTICE_CHECKED } from "@/content/farm-notices";

/** The explorer, the guide, the outline, the receipt verifier, and a page
 *  for each reviewed farm advert. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base =
    process.env.VERCEL_PROJECT_PRODUCTION_URL != null
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : (process.env.VERCEL_URL ?? "http://localhost:3000");
  return [
    { url: `${base}/`, lastModified: new Date() },
    { url: `${base}/guide`, lastModified: new Date() },
    { url: `${base}/outline`, lastModified: new Date() },
    { url: `${base}/verify`, lastModified: new Date() },
    ...FARM_NOTICES.map((n) => ({
      url: `${base}/farm/${n.id}`,
      lastModified: new Date(n.checkedAt ?? NOTICE_CHECKED),
    })),
  ];
}
