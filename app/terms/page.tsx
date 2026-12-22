import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Page() {
  return (
    <PolicyPage title="Terms of Service">
      <PolicySection
        heading="Orders and prices"
        items={[
          "Prices are in Indian rupees. Delivery is charged separately and shown before you pay.",
          "An order is confirmed only after payment succeeds.",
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
        heading="General"
        items={[
          "The Shipping, Refund and Privacy policies form part of these terms.",
          "These terms follow the laws of India, and the courts at Shimla, Himachal Pradesh have jurisdiction.",
        ]}
      />
    </PolicyPage>
  );
}
