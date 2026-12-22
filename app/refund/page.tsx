import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Refund and Cancellation Policy" };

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
          "Tell us on WhatsApp within 24 hours of delivery, with your order number and clear photos of the box and fruit.",
          "After checking, we will send a replacement if stock allows, or refund the affected amount.",
          "Small differences in size, shape and colour are normal for fresh fruit and are not damage.",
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
