"use client";

import type { ReactNode } from "react";
import Checkout from "./Checkout";
import { OrderActions, ProductPhoto, ReferencePhotoNote } from "./ProductParts";
import type { Product } from "./types";
import { useBoxSelection } from "./useBoxSelection";

/** The top of a product page: photo, details, box buttons, then checkout. */
export default function ProductBuy({ product, children }: { product: Product; children: ReactNode }) {
  const { selection, setSelection, choose } = useBoxSelection();

  return (
    <>
      <div className="mt-2 grid items-start gap-6 md:grid-cols-2 md:gap-8">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-mist-200 bg-white">
          <ProductPhoto product={product} eager />
          <div className="pb-2 empty:hidden">
            <ReferencePhotoNote product={product} />
          </div>
        </div>
        <div className="min-w-0 break-words">
          {children}
          <OrderActions product={product} onChoose={(boxKg) => choose(product, boxKg)} />
        </div>
      </div>

      {selection && (
        <section aria-labelledby="order-heading">
          <h2 id="order-heading" className="sr-only">
            Your order
          </h2>
          <Checkout selection={selection} onChange={setSelection} />
        </section>
      )}
    </>
  );
}
