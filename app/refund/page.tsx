import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Refund and Cancellation Policy",
  "How to cancel an order, and refunds for damaged fruit.",
  "/refund"
);

export default function Page() {
  return (
    <PolicyPage title="Refund and Cancellation Policy">
      <PolicySection
        heading="Cancelling an order"
        items={[
          "You can cancel for a full refund at any time before your order is packed.",
          "Because apples are perishable, an order cannot be cancelled after it is packed.",
          "If you pay and we cannot supply your order, we refund the full payment.",
        ]}
      />
      <PolicySection
        heading="Damaged or spoiled fruit"
        items={[
          "Message us on WhatsApp with your order number and clear photos of the box and fruit. A short video helps.",
          "We refund money for damaged fruit. We do not send a replacement.",
          "The refund is for the damaged share of your box. If every apple is ruined, that is the whole order.",
          "Small differences in size, shape and colour are normal for fresh fruit and are not damage.",
        ]}
      />
      <PolicySection
        heading="How soon to tell us"
        items={[
          "Within 24 hours of delivery: a full refund for the damaged fruit.",
          "After 24 and up to 48 hours: half of it.",
          "After 48 and up to 72 hours: one third of it.",
          "After 72 hours we cannot give a refund.",
        ]}
      />
      <PolicySection
        heading="Refunds and visits"
        items={[
          "Approved refunds go back to the original payment method, usually within 5 to 7 working days.",
          "Orchard visits are not paid for online. Please tell us as early as you can if you need to cancel one.",
        ]}
      />
    </PolicyPage>
  );
}
