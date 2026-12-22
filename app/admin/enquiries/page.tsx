"use client";

import ContactLinks from "@/components/admin/ContactLinks";
import Details from "@/components/admin/Details";
import StatusList from "@/components/admin/StatusList";
import {
  ALL_VARIETIES,
  BUSINESS_TYPES,
  ENQUIRY_STATUSES,
  FREQUENCIES,
  PACKAGING,
} from "@/lib/enquiry";
import { calendarDate, indiaTime, rupees } from "@/lib/format";

type Enquiry = {
  id: string;
  inquiryNumber: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  designation: string | null;
  businessType: string;
  annualVolumeKg: string | number;
  targetPrice: string | number | null;
  varieties: string[];
  deliveryCity: string;
  deliveryState: string;
  deliveryPincode: string;
  packagingType: string;
  deliveryFrequency: string;
  startDate: string;
  contractMonths: number;
  specialRequirements: string | null;
  status: string;
  createdAt: string;
};

const otherStatuses = (status: string) => Object.keys(ENQUIRY_STATUSES).filter((next) => next !== status);

/** A date that was left blank is saved as the moment of sending, so only a whole day was chosen. */
const startDay = (iso: string) => (iso.includes("T00:00:00.000") ? calendarDate(iso) : "Not given");

export default function AdminEnquiriesPage() {
  return (
    <StatusList<Enquiry>
      title="Wholesale enquiries"
      path="/admin/enquiries"
      api="/api/admin/enquiries"
      words={{ one: "enquiry", many: "enquiries", none: "No wholesale enquiries yet." }}
      filters={[{ name: "status", label: "Status", all: "All statuses", options: ENQUIRY_STATUSES }]}
      statuses={ENQUIRY_STATUSES}
      nextStatuses={otherStatuses}
    >
      {(enquiry) => (
        <>
          <h2 className="mt-3 break-words text-lg">{enquiry.companyName}</h2>
          <p className="break-words text-sm font-semibold">
            {[enquiry.contactName, enquiry.designation].filter(Boolean).join(", ")}
          </p>
          <p className="break-all font-mono text-xs text-mist-600">{enquiry.inquiryNumber}</p>
          <p className="text-sm text-mist-600">Received {indiaTime(enquiry.createdAt)}</p>
          <Details
            rows={[
              ["Business type", BUSINESS_TYPES[enquiry.businessType] ?? enquiry.businessType],
              ["Per year", `${Number(enquiry.annualVolumeKg).toLocaleString("en-IN")} kg`],
              ["Target price", enquiry.targetPrice && `${rupees(Number(enquiry.targetPrice))} per kg`],
              ["Varieties", enquiry.varieties.map((variety) => ALL_VARIETIES[variety] ?? variety).join(", ")],
              ["Deliver to", `${enquiry.deliveryCity}, ${enquiry.deliveryState} ${enquiry.deliveryPincode}`],
              ["Packaging", PACKAGING[enquiry.packagingType] ?? enquiry.packagingType],
              ["How often", FREQUENCIES[enquiry.deliveryFrequency] ?? enquiry.deliveryFrequency],
              ["Start date", startDay(enquiry.startDate)],
              ["Contract", `${enquiry.contractMonths} ${enquiry.contractMonths === 1 ? "month" : "months"}`],
              ["Phone", enquiry.phone],
              ["Email", enquiry.email],
              ["Special requirements", enquiry.specialRequirements],
            ]}
          />
          <ContactLinks
            name={enquiry.contactName}
            phone={enquiry.phone}
            email={enquiry.email}
            about="wholesale enquiry"
            reference={enquiry.inquiryNumber}
          />
        </>
      )}
    </StatusList>
  );
}
