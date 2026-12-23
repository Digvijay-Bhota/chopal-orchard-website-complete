import { BOX_SIZES_KG } from "@/lib/boxes";
import { seasonState } from "@/lib/season";

export interface Product {
  id: string;
  slug: string;
  name: string;
  variety?: string;
  tagline: string;
  description: string;
  pricePerKg: number;
  comparePrice: number | null;
  stockKg: number;
  isAvailable: boolean;
  isPreOrder: boolean;
  preOrderOpens: string | null;
  preOrderCloses: string | null;
  harvestStart: string | null;
  harvestEnd: string | null;
  images: string[];
}

export interface Selection {
  product: Product;
  boxKg: number;
  boxes: number;
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export const day = (value: string) =>
  // Stored as UTC midnight, so read as UTC: the server and browser then agree.
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function orderStatus(product: Product) {
  const season = seasonState(product);
  if (season === "closed") return { canOrder: false, closed: true, label: "Season closed" };
  if (!product.isAvailable) return { canOrder: false, closed: false, label: "Not available" };
  if (product.stockKg < BOX_SIZES_KG[0]) return { canOrder: false, closed: false, label: "Sold out" };
  return { canOrder: true, closed: false, label: season === "preorder" ? "Pre-order" : "In season" };
}
