import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { HOLD_MINUTES } from "@/lib/orders";
import { TOUR_MAX_GUESTS } from "@/lib/tour";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Terms of Service",
  "Terms for orders, prices, orchard visits, farm stays, wholesale enquiries and reviews.",
  "/terms"
);

export default function Page() {
  return (
    <PolicyPage title="Terms of Service" updated="23 December 2026">
      <PolicySection
        heading="Orders and prices"
        items={[
          "Prices are in Indian rupees. Delivery is charged separately and shown before you pay.",
          "An order is confirmed only after payment succeeds.",
          `We hold the stock for ${HOLD_MINUTES} minutes while you pay. If you pay later and the fruit has gone, we refund you.`,
          "Orders depend on available stock and the harvest. If we cannot supply a paid order, we refund it.",
          "Please give a correct address and a phone number we can reach.",
        ]}
      />
      <PolicySection
        heading="The fruit"
        items={[
          "Apples are a natural product, so size, shape and colour vary.",
          "Refrigerate or keep in a cool, dry place after delivery.",
        ]}
      />
      <PolicySection
        heading="Visits, farm stays and wholesale"
        items={[
          "A visit request is not a confirmed booking until we contact you and confirm it.",
          `We host up to ${TOUR_MAX_GUESTS} guests a day. You pay nothing online to request a visit.`,
          "A farm stay request is not a booking until we contact you and confirm it. You pay nothing online to request a stay, and we agree the price when we confirm.",
          "A wholesale enquiry is not an order.",
        ]}
      />
      <PolicySection
        heading="Reviews"
        items={[
          "Only a buyer with a paid order for an apple can review it, once for each order. A cancelled or refunded order cannot be used.",
          "A review appears after we approve it. We may leave one out or remove it.",
        ]}
      />
      <PolicySection
        heading="General"
        items={[
          "The Shipping, Refund and Privacy policies form part of these terms.",
          "These terms follow the laws of India, and the courts at Shimla, Himachal Pradesh have jurisdiction.",
        ]}
      />
    </PolicyPage>
  );
}
