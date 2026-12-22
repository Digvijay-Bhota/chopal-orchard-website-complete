import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

// Kept out of search: the page after payment shows one buyer's order.
export const metadata: Metadata = {
  ...pageMetadata("Your order", "Your apple order and how its payment stands.", "/checkout/success"),
  robots: { index: false },
};

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return children;
}
