"use client";

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import FormError from "@/components/FormError";
import { ORCHARD_PHOTOS } from "@/components/OrchardPhoto";
import PausedNotice from "@/components/PausedNotice";
import ZoomablePhoto from "@/components/ZoomablePhoto";
import SentNotice from "@/components/SentNotice";
import { useToday } from "@/components/useToday";
import { TOUR_MAX_GUESTS, TOUR_PRICE_PER_GUEST, TOUR_SLOTS, VISIT_SLOT } from "@/lib/tour";

const EMPTY = { guestName: "", guestPhone: "", guestEmail: "", visitDate: "", tourSlot: VISIT_SLOT };

export default function EcoTourismBooking({ paused = false }: { paused?: boolean }) {
  const [form, setForm] = useState(EMPTY);
  // Kept as typed: turning an empty box into 1 made "3" become "13".
  const [guests, setGuests] = useState("2");
  const [loading, setLoading] = useState(false);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  // The orchard's today: the server refuses dates before it.
  const today = useToday("Asia/Kolkata");

  const bind = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, guestsCount: Number(guests) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) return setError(data?.error || "Could not send your request. Please try again.");
      setReference(data.bookingNumber);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="visit-us" className="section bg-white">
      <div className="wrap grid items-start gap-8 md:grid-cols-2">
        <div>
          <p className="eyebrow">Tour</p>
          <h2 className="section-title">Visit the orchard</h2>
          <p className="lead">
            Walk through our orchard and village in Chopal, and pick apples by hand in harvest season. A welcome tea is free.
          </p>
          <p className="mt-2 text-mist-700">Visits run from {TOUR_SLOTS[VISIT_SLOT]}. Lunch is extra.</p>
          <p className="mt-4 text-lg font-bold">₹{TOUR_PRICE_PER_GUEST} per guest</p>
          <p className="text-sm text-mist-700">
            We host up to {TOUR_MAX_GUESTS} visitors a day. You do not pay online when you request a visit.
          </p>
          <ZoomablePhoto
            {...ORCHARD_PHOTOS.courtyard}
            large="/photos/courtyard-1280.webp"
            loading="lazy"
            className="mt-6 h-auto w-full rounded-2xl"
          />
        </div>

        {paused ? (
          <PausedNotice title="Visit requests are paused for now." ask="Hi! I would like to visit the orchard." />
        ) : reference ? (
          <SentNotice title="Request received">
            <p className="mt-2 font-bold">Reference: {reference}</p>
            <p className="mt-2">
              {guests} guest(s) on {form.visitDate}. We will contact you to confirm.
            </p>
          </SentNotice>
        ) : (
          <form onSubmit={submit} className="card space-y-4">
            <Field id="tour-name" label="Full name" autoComplete="name" required maxLength={100} {...bind("guestName")} />
            <Field id="tour-phone" label="Phone number" type="tel" autoComplete="tel" required maxLength={25} {...bind("guestPhone")} />
            <Field id="tour-email" label="Email address" type="email" autoComplete="email" required maxLength={254} {...bind("guestEmail")} />
            {/* The date is wider, or its year is cut off on a narrow phone. */}
            <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
              <Field
                id="tour-date"
                label="Visit date"
                type="date"
                required
                min={today}
                {...bind("visitDate")}
              />
              <Field
                id="tour-guests"
                label="Guests"
                type="number"
                min={1}
                max={TOUR_MAX_GUESTS}
                required
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
              />
            </div>
            <p className="text-sm" aria-live="polite">
              {Number(guests) >= 1 && (
                <>
                  Total for {guests}: <strong>₹{(TOUR_PRICE_PER_GUEST * Number(guests)).toLocaleString("en-IN")}</strong>
                </>
              )}
            </p>
            {error && <FormError message={error} ask="Hi! I need help requesting an orchard visit." />}
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? "Sending…" : "Request visit"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
