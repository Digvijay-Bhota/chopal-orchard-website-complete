/** Search and sharing details for a product page, from database fields only. */

import type { Metadata } from "next";
import { orderStatus, type Product } from "../components/shop/types";
import { BOX_SIZES_KG, boxPrice } from "./boxes";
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
      images: image ? [image] : undefined,
    },
  };
}

export function boxAvailability(product: Product, kg: number) {
  if (!orderStatus(product).canOrder || product.stockKg < kg) return "OutOfStock";
  return seasonState(product) === "preorder" ? "PreOrder" : "InStock";
}

export function productJsonLd(product: ShopProduct) {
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
