"use client";

import Link from "next/link";
import LinkPending from "@/components/LinkPending";
import { productPath } from "@/lib/site";
import FavouriteButton from "./FavouriteButton";
import { HarvestDates, OrderActions, PricePerKg, ProductPhoto, ReferencePhotoNote, StatusBadge } from "./ProductParts";
import type { Product } from "./types";

export default function ProductCard({
  product,
  selected,
  onChoose,
  onSavePress,
}: {
  product: Product;
  selected: boolean;
  onChoose: (boxKg: number) => void;
  onSavePress: (button: HTMLButtonElement) => void;
}) {
  const href = productPath(product.slug);

  return (
    <article className={`card overflow-hidden !p-0 ${selected ? "ring-2 ring-ruby-700" : ""}`}>
      {/* The name below is the link for keyboard and screen reader users. */}
      <Link href={href} tabIndex={-1} aria-hidden className="relative block">
        <ProductPhoto product={product} />
        <LinkPending className="absolute right-3 top-3 !h-8 !w-8 rounded-full bg-white p-1.5" />
      </Link>
      <ReferencePhotoNote product={product} />
      <div className="break-words p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge product={product} />
          <FavouriteButton slug={product.slug} name={product.name} onPress={onSavePress} />
        </div>
        <h3 className="mt-1 text-xl">
          <Link href={href} className="block py-2 hover:text-ruby-700">
            {product.name}
            {/* No width of its own, so it can never wrap onto an empty line under the name. */}
            <LinkPending className="-mr-5 ml-1 inline-block align-middle" />
          </Link>
        </h3>
        <p className="text-sm font-semibold text-mist-700">{product.tagline}</p>
        <p className="mt-2 text-sm leading-relaxed text-mist-600">{product.description}</p>
        <HarvestDates product={product} />
        <Link href={href} className="link inline-flex min-h-12 items-center gap-2 text-sm">
          <span>
            See details<span className="sr-only"> of {product.name}</span>
          </span>
          <LinkPending />
        </Link>
        <PricePerKg product={product} />
        <OrderActions product={product} onChoose={onChoose} />
      </div>
    </article>
  );
}
