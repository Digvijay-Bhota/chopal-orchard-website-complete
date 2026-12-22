import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { DELIVERY_ZONES } from "@/lib/delivery";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Shipping Policy",
  "Box sizes, where we deliver, dispatch times, delivery charges and tracking.",
  "/shipping"
);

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
          ...DELIVERY_ZONES.map((zone) => `We deliver to ${zone.areas}.`),
          "For other places, message us on WhatsApp before you order.",
          "Orders are normally dispatched within 3 working days of payment. Pre-orders are dispatched when the harvest starts.",
          "Delivery usually takes 3 to 7 working days after dispatch. Weather and road closures in the hills can add delay.",
        ]}
      />
      <PolicySection
        heading="Charges and tracking"
        items={[
          ...DELIVERY_ZONES.map(
            (zone) => `Delivery costs ₹${zone.chargePer5Kg} for every 5 kg, on top of the price of the apples.`
          ),
          "Checkout shows the delivery charge and the total before you pay.",
          "You can follow your order on the Track my order page with your order number and phone number.",
          "If we cannot deliver to your address, we will contact you and refund the payment.",
        ]}
      />
    </PolicyPage>
  );
}
