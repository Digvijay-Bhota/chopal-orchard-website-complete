import { useState } from "react";
import type { Product, Selection } from "./types";

/** The box being bought. Choosing one moves to the checkout form. */
export function useBoxSelection() {
  const [selection, setSelection] = useState<Selection | null>(null);

  function choose(product: Product, boxKg: number) {
    setSelection({ product, boxKg, boxes: 1 });
    // Wait for the form to appear before moving to it.
    setTimeout(() => {
      document.getElementById("checkout-heading")?.focus({ preventScroll: true });
      // No behavior given: the CSS decides, and turns smooth scrolling off for reduced motion.
      document.getElementById("checkout")?.scrollIntoView();
    }, 50);
  }

  return { selection, setSelection, choose };
}
