"use client";

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import SentNotice from "@/components/SentNotice";
import { useToday } from "@/components/useToday";
import { TOUR_MAX_GUESTS, TOUR_PRICE_PER_GUEST, TOUR_SLOTS } from "@/lib/tour";

const EMPTY = { guestName: "", guestPhone: "", guestEmail: "", visitDate: "", tourSlot: "MORNING_9AM" };

export default function EcoTourismBooking() {
  const [form, setForm] = useState(EMPTY);
  const [guests, setGuests] = useState(2);
  const [loading, setLoading] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [error, setError] = useState("");
  const today = useToday();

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
        body: JSON.stringify({ ...form, guestsCount: guests }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) return setError(data?.error || "Could not send your request. Please try again.");
      setReference(data.bookingNumber || data.booking?.bookingNumber || "");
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
          <p className="mt-4 text-lg font-bold">₹{TOUR_PRICE_PER_GUEST} per guest</p>
          <p className="text-sm text-mist-700">
            We host up to {TOUR_MAX_GUESTS} visitors a day. You do not pay online when you request a visit.
          </p>
        </div>

        {reference !== null ? (
          <SentNotice title="Request received">
            {reference && <p className="mt-2 font-bold">Reference: {reference}</p>}
            <p className="mt-2">
              {guests} guest(s) on {form.visitDate}. We will contact you to confirm.
            </p>
          </SentNotice>
        ) : (
          <form onSubmit={submit} className="card space-y-4">
            <Field id="tour-name" label="Full name" autoComplete="name" required {...bind("guestName")} />
            <Field id="tour-phone" label="Phone number" type="tel" autoComplete="tel" required {...bind("guestPhone")} />
            <Field id="tour-email" label="Email address" type="email" autoComplete="email" required {...bind("guestEmail")} />
            <div className="grid grid-cols-2 gap-3">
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
                value={guests}
                onChange={(e) => setGuests(parseInt(e.target.value) || 1)}
              />
            </div>
            <div>
              <label htmlFor="tour-slot" className="label">
                Time
              </label>
              <select id="tour-slot" className="input" {...bind("tourSlot")}>
                {Object.entries(TOUR_SLOTS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm" aria-live="polite">
              Total for {guests}: <strong>₹{(TOUR_PRICE_PER_GUEST * guests).toLocaleString("en-IN")}</strong>
            </p>
            {error && (
              <p role="alert" className="notice-error">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? "Sending…" : "Request visit"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
