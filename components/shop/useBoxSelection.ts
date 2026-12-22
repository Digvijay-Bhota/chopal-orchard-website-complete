import { useState } from "react";
import type { Product, Selection } from "./types";

/** The box being bought. Choosing one brings the checkout form into view. */
export function useBoxSelection() {
  const [selection, setSelection] = useState<Selection | null>(null);

  function choose(product: Product, boxKg: number) {
    setSelection({ product, boxKg, boxes: 1 });
    // Wait for the form to appear before scrolling to it.
    setTimeout(() => document.getElementById("checkout")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return { selection, setSelection, choose };
}
