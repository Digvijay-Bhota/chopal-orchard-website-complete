/** Search and sharing details for a product page, from database fields only. */

import type { Metadata } from "next";
import { orderStatus, type Product } from "../components/shop/types";
import { BOX_SIZES_KG, boxPrice } from "./boxes";
import { SHARE_IMAGE } from "./pageMetadata";
import { seasonState } from "./season";
import type { ShopProduct } from "./shopProducts";
import { productPath, SITE_NAME, SITE_URL } from "./site";

const httpsOnly = (images: string[]) => images.filter((image) => image.startsWith("https://"));

export function productMetadata(product: ShopProduct): Metadata {
  const title = product.seoTitle?.trim() || product.name;
  const description = product.seoDescription?.trim() || product.shortDesc;
  const url = productPath(product.slug);
  const image = httpsOnly(product.images)[0];

  return {
    // A title that already names the shop skips the "| shop name" template.
    title: /chopal (apple )?orchard/i.test(title) ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      title,
      description,
      url,
      images: [image ?? SHARE_IMAGE],
    },
  };
}

export function boxAvailability(product: Product, kg: number) {
  if (!orderStatus(product).canOrder || product.stockKg < kg) return "OutOfStock";
  return seasonState(product) === "preorder" ? "PreOrder" : "InStock";
}

/**
 * `reviews` counts the approved reviews only, and is null if they could not be read. Reviewers have
 * no names here, and Google wants one for each `review`, so only the total rating is given.
 */
export function productJsonLd(product: ShopProduct, reviews: { count: number; average: number } | null = null) {
  const url = `${SITE_URL}${productPath(product.slug)}`;
  const images = httpsOnly(product.images);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    ...(images.length ? { image: images } : {}),
    sku: product.slug,
    url,
    ...(reviews?.count
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(reviews.average.toFixed(1)),
            reviewCount: reviews.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    offers: BOX_SIZES_KG.map((kg) => ({
      "@type": "Offer",
      name: `${kg} kg box`,
      price: boxPrice(product.pricePerKg, kg),
      priceCurrency: "INR",
      availability: `https://schema.org/${boxAvailability(product, kg)}`,
      url,
    })),
  };
}

export function breadcrumbJsonLd(product: ShopProduct) {
  const trail = [
    [SITE_NAME, SITE_URL],
    [product.name, `${SITE_URL}${productPath(product.slug)}`],
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, item], index) => ({ "@type": "ListItem", position: index + 1, name, item })),
  };
}
