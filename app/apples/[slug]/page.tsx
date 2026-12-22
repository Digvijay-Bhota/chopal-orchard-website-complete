import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductReviews from "@/components/ProductReviews";
import FavouriteButton from "@/components/shop/FavouriteButton";
import ProductBuy from "@/components/shop/ProductBuy";
import { HarvestDates, PricePerKg, StatusBadge } from "@/components/shop/ProductParts";
import { varietyName } from "@/lib/enquiry";
import { jsonLd } from "@/lib/jsonLd";
import { prisma } from "@/lib/prisma";
import { breadcrumbJsonLd, productJsonLd, productMetadata } from "@/lib/productSeo";
import { loadProductReviews } from "@/lib/reviews";
import { findShopProduct } from "@/lib/shopProducts";

// Price and stock must be current, and the build needs no database.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache((slug: string) => findShopProduct(prisma, slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).slug);
  return product ? productMetadata(product) : {};
}

export default async function ApplePage({ params }: Props) {
  const product = await load((await params).slug);
  if (!product) notFound();
  // Read once, for the page and its structured data. The apple can still be bought without them.
  const reviews = await loadProductReviews(prisma, product.id).catch((error) => {
    console.error("[REVIEWS_ERROR]", error);
    return null;
  });

  return (
    <main className="wrap section !pt-4">
      {[productJsonLd(product, reviews), breadcrumbJsonLd(product)].map((data) => (
        <script key={data["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      ))}
      <Link href="/#our-apples" className="link inline-flex min-h-12 items-center">
        ← All apples
      </Link>

      <ProductBuy product={product}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge product={product} />
          <FavouriteButton slug={product.slug} name={product.name} />
        </div>
        <h1 className="page-title mt-3">{product.name}</h1>
        <p className="mt-1 text-sm text-mist-600">{varietyName(product.variety)}</p>
        <p className="mt-3 font-semibold text-mist-800">{product.tagline}</p>
        <p className="mt-2 whitespace-pre-line leading-relaxed text-mist-700">{product.description}</p>
        <HarvestDates product={product} />
        <PricePerKg product={product} />
      </ProductBuy>

      <p className="mt-8 flex flex-wrap gap-x-6 text-sm">
        <Link href="/#traceability" className="link inline-flex min-h-12 items-center">
          Trace your box
        </Link>
        <Link href="/shipping" className="link inline-flex min-h-12 items-center">
          Shipping
        </Link>
      </p>

      <ProductReviews loaded={reviews} slug={product.slug} />
    </main>
  );
}
