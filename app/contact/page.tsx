import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Contact Us" };

export default function Page() {
  return (
    <PolicyPage title="Contact Us">
      <PolicySection
        heading="Reach us"
        items={[
          "WhatsApp is the quickest way, using the link below.",
          "Location: Chopal, Shimla, Himachal Pradesh, India.",
          "For an order, include your order number.",
        ]}
      />
    </PolicyPage>
  );
}
