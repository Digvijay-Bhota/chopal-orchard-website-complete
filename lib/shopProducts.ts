/** Public product reads. `db` is passed in so tests can use a fake. */

import type { PrismaClient } from "@prisma/client";
import type { MetadataRoute } from "next";
import type { Product } from "../components/shop/types";
import { productPath, SITE_URL } from "./site";
import { SLUG } from "./slug";

export interface ShopProduct extends Product {
  variety: string;
  shortDesc: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

type Db = Pick<PrismaClient, "product">;

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export async function findShopProduct(db: Db, slug: string): Promise<ShopProduct | null> {
  if (!SLUG.test(slug)) return null;

  const row = await db.product.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      variety: true,
      tagline: true,
      description: true,
      shortDesc: true,
      pricePerKg: true,
      comparePrice: true,
      stockKg: true,
      isAvailable: true,
      isPreOrder: true,
      preOrderOpens: true,
      preOrderCloses: true,
      harvestStart: true,
      harvestEnd: true,
      images: true,
      seoTitle: true,
      seoDescription: true,
    },
  });
  if (!row) return null;

  return {
    ...row,
    pricePerKg: Number(row.pricePerKg),
    comparePrice: row.comparePrice === null ? null : Number(row.comparePrice),
    stockKg: Number(row.stockKg),
    preOrderOpens: iso(row.preOrderOpens),
    preOrderCloses: iso(row.preOrderCloses),
    harvestStart: iso(row.harvestStart),
    harvestEnd: iso(row.harvestEnd),
  };
}

/** The fixed pages are still listed if the database is down. Policy drafts are left out. */
export async function sitemapEntries(db: Db): Promise<MetadataRoute.Sitemap> {
  const fixed = [{ url: SITE_URL }, { url: `${SITE_URL}/track` }];
  try {
    const products = await db.product.findMany({
      where: { isAvailable: true },
      select: { slug: true },
      orderBy: { createdAt: "asc" },
    });
    const pages = products
      .filter(({ slug }) => SLUG.test(slug))
      .map(({ slug }) => ({ url: `${SITE_URL}${productPath(slug)}` }));
    return [...fixed, ...pages];
  } catch (error) {
    console.error("[SITEMAP_ERROR]", error);
    return fixed;
  }
}
