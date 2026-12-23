"use client";

import ContactLinks from "@/components/admin/ContactLinks";
import Details from "@/components/admin/Details";
import StatusList from "@/components/admin/StatusList";
import { nextStayStatuses, nightsBetween, STAY_STATUSES, STAY_TYPES, type StayType } from "@/lib/farmStay";
import { calendarDate, indiaTime } from "@/lib/format";

type Stay = {
  id: string;
  requestNumber: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  stayType: StayType;
  guestCount: number;
  checkIn: string;
  checkOut: string;
  mealsWanted: boolean;
  specialRequests: string | null;
  status: string;
  createdAt: string;
};

export default function AdminStaysPage() {
  return (
    <StatusList<Stay>
      title="Stay requests"
      intro="A new request holds its place until you answer. Call the guest, agree the price, then confirm or decline it."
      path="/admin/stays"
      api="/api/admin/stays"
      words={{ one: "stay request", many: "stay requests", none: "No stay requests yet." }}
      filters={[
        { name: "status", label: "Status", all: "All statuses", options: STAY_STATUSES },
        { name: "when", label: "Stay dates", all: "All dates", options: { upcoming: "Upcoming", past: "Past" } },
      ]}
      statuses={STAY_STATUSES}
      nextStatuses={nextStayStatuses}
    >
      {(stay) => {
        const nights = nightsBetween(stay.checkIn, stay.checkOut);
        return (
          <>
            <h2 className="mt-3 break-words text-lg">{stay.guestName}</h2>
            <p className="text-xl font-bold">{calendarDate(stay.checkIn)}</p>
            <p className="break-all font-mono text-xs text-mist-600">{stay.requestNumber}</p>
            <p className="text-sm text-mist-600">Requested {indiaTime(stay.createdAt)}</p>
            <Details
              rows={[
                ["Stay", STAY_TYPES[stay.stayType] ?? stay.stayType],
                ["People", stay.guestCount],
                ["Nights", nights],
                ["Check-out", calendarDate(stay.checkOut)],
                ["Meals", stay.mealsWanted ? "Wanted" : "Not wanted"],
                ["Phone", stay.guestPhone],
                ["Email", stay.guestEmail],
                ["Note", stay.specialRequests],
              ]}
            />
            <ContactLinks
              name={stay.guestName}
              phone={stay.guestPhone}
              email={stay.guestEmail}
              about="stay request"
              reference={stay.requestNumber}
            />
          </>
        );
      }}
    </StatusList>
  );
}
