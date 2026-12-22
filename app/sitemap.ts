import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { sitemapEntries } from "@/lib/shopProducts";

export const dynamic = "force-dynamic";

export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(prisma);
}
