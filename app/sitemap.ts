import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Policy pages are left out while they are drafts.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL }, { url: `${SITE_URL}/track` }];
}
