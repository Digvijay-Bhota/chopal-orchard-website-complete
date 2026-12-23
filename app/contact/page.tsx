import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { ORCHARD_ADDRESS, PHONE_DISPLAY, WHATSAPP_NUMBER } from "@/lib/site";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Contact Us",
  "Phone, WhatsApp and orchard address of Chopal Apple Orchard.",
  "/contact"
);

export default function Page() {
  return (
    <PolicyPage title="Contact Us">
      <PolicySection
        heading="Reach us"
        items={[
          "WhatsApp is the quickest way, using the link below.",
          <>
            Phone and WhatsApp:{" "}
            <a className="link whitespace-nowrap" href={`tel:+${WHATSAPP_NUMBER}`}>
              {PHONE_DISPLAY}
            </a>
          </>,
          `Orchard: ${ORCHARD_ADDRESS}, India.`,
          "For an order, include your order number.",
        ]}
      />
    </PolicyPage>
  );
}
