"use client";

import ContactLinks from "@/components/admin/ContactLinks";
import Details from "@/components/admin/Details";
import StatusList from "@/components/admin/StatusList";
import { calendarDate, indiaTime, rupees } from "@/lib/format";
import { BOOKING_STATUSES, nextBookingStatuses, TOUR_SLOTS, TOUR_TYPES } from "@/lib/tour";

type Booking = {
  id: string;
  bookingNumber: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestCount: number;
  tourDate: string;
  tourSlot: string;
  tourType: string;
  dietaryRestrictions: string | null;
  specialRequests: string | null;
  amount: string | number;
  paymentStatus: string;
  status: string;
  createdAt: string;
};

const PAYMENT: Record<string, string> = {
  PENDING: "not paid",
  PROCESSING: "payment processing",
  COMPLETED: "paid",
  FAILED: "payment failed",
  REFUNDED: "refunded",
};

export default function AdminBookingsPage() {
  return (
    <StatusList<Booking>
      title="Tour bookings"
      intro="New requests start as Booked. Call the guest to confirm the visit."
      path="/admin/bookings"
      api="/api/admin/bookings"
      words={{ one: "booking", many: "bookings", none: "No tour bookings yet." }}
      filters={[
        { name: "status", label: "Status", all: "All statuses", options: BOOKING_STATUSES },
        { name: "when", label: "Visit date", all: "All dates", options: { upcoming: "Upcoming", past: "Past" } },
      ]}
      statuses={BOOKING_STATUSES}
      nextStatuses={nextBookingStatuses}
    >
      {(booking) => (
        <>
          <h2 className="mt-3 break-words text-lg">{booking.guestName}</h2>
          <p className="text-xl font-bold">{calendarDate(booking.tourDate)}</p>
          <p className="break-all font-mono text-xs text-mist-600">{booking.bookingNumber}</p>
          <p className="text-sm text-mist-600">Requested {indiaTime(booking.createdAt)}</p>
          <Details
            rows={[
              ["Time", TOUR_SLOTS[booking.tourSlot] ?? booking.tourSlot],
              ["Tour", TOUR_TYPES[booking.tourType] ?? booking.tourType],
              ["Guests", booking.guestCount],
              ["Amount", `${rupees(Number(booking.amount))}, ${PAYMENT[booking.paymentStatus] ?? booking.paymentStatus}`],
              ["Phone", booking.guestPhone],
              ["Email", booking.guestEmail],
              ["Dietary needs", booking.dietaryRestrictions],
              ["Special requests", booking.specialRequests],
            ]}
          />
          <ContactLinks
            name={booking.guestName}
            phone={booking.guestPhone}
            email={booking.guestEmail}
            about="tour booking"
            reference={booking.bookingNumber}
          />
        </>
      )}
    </StatusList>
  );
}
