"use client";

import Link from "next/link";
import { productPath } from "@/lib/site";
import { HarvestDates, OrderActions, PricePerKg, ProductPhoto, StatusBadge } from "./ProductParts";
import type { Product } from "./types";

export default function ProductCard({
  product,
  selected,
  onChoose,
}: {
  product: Product;
  selected: boolean;
  onChoose: (boxKg: number) => void;
}) {
  const href = productPath(product.slug);

  return (
    <article className={`card overflow-hidden !p-0 ${selected ? "ring-2 ring-ruby-700" : ""}`}>
      {/* The name below is the link for keyboard and screen reader users. */}
      <Link href={href} tabIndex={-1} aria-hidden className="block">
        <ProductPhoto product={product} />
      </Link>
      <div className="break-words p-5">
        <StatusBadge product={product} />
        <h3 className="mt-1 text-xl">
          <Link href={href} className="block py-2 hover:text-ruby-700">
            {product.name}
          </Link>
        </h3>
        <p className="text-sm font-semibold text-mist-700">{product.tagline}</p>
        <p className="mt-2 text-sm leading-relaxed text-mist-600">{product.description}</p>
        <HarvestDates product={product} />
        <Link href={href} className="link inline-flex min-h-12 items-center text-sm">
          See details<span className="sr-only"> of {product.name}</span>
        </Link>
        <PricePerKg product={product} />
        <OrderActions product={product} onChoose={onChoose} />
      </div>
    </article>
  );
}
