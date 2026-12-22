import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Shipping Policy" };

export default function Page() {
  return (
    <PolicyPage title="Shipping Policy">
      <PolicySection
        heading="What we send"
        items={[
          "Apples are sold in 5 kg and 10 kg boxes.",
          "Fruit is picked in season, so dispatch depends on the harvest.",
        ]}
      />
      <PolicySection
        heading="Where and when"
        items={[
          "We deliver to addresses in India that our courier partners reach.",
          "Orders are normally dispatched within 3 working days of payment. Pre-orders are dispatched when the harvest starts.",
          "Delivery usually takes 3 to 7 working days after dispatch. Weather and road closures in the hills can add delay.",
        ]}
      />
      <PolicySection
        heading="Charges and tracking"
        items={[
          "Delivery is included in the price shown at checkout.",
          "You can follow your order on the Track my order page with your order number and phone number.",
          "If we cannot deliver to your address, we will contact you and refund the payment.",
        ]}
      />
    </PolicyPage>
  );
}
