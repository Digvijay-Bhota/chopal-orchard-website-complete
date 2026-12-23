import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { businessDetails, businessLines } from "@/lib/business";
import { ORCHARD_ADDRESS, PHONE_DISPLAY, WHATSAPP_NUMBER } from "@/lib/site";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Contact Us",
  "Phone, WhatsApp and orchard address of Chopal Apple Orchard.",
  "/contact"
);

/** Long names and addresses wrap on a narrow phone. */
const wrapped = (text: string) => <span className="[overflow-wrap:anywhere]">{text}</span>;

export default function Page() {
  const business = businessDetails();
  const lines = businessLines(business);
  const { grievance } = business;

  return (
    <PolicyPage title="Contact Us" updated="23 December 2026">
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
      {lines.length > 0 && <PolicySection heading="Business details" items={lines.map(wrapped)} />}
      {grievance && (
        <PolicySection
          heading="Grievance contact"
          items={[
            wrapped(grievance.name),
            ...(grievance.email
              ? [
                  <>
                    Email:{" "}
                    <a className="link [overflow-wrap:anywhere]" href={`mailto:${grievance.email}`}>
                      {grievance.email}
                    </a>
                  </>,
                ]
              : []),
            ...(grievance.phone
              ? [
                  <>
                    Phone:{" "}
                    <a className="link whitespace-nowrap" href={`tel:${grievance.phone.replace(/[^+\d]/g, "")}`}>
                      {grievance.phone}
                    </a>
                  </>,
                ]
              : []),
          ]}
        />
      )}
    </PolicyPage>
  );
}
