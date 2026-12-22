"use client";

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import { TOUR_PRICE_PER_GUEST } from "@/lib/tour";

const EMPTY = { guestName: "", guestPhone: "", guestEmail: "", visitDate: "", tourSlot: "MORNING_9AM" };

export default function EcoTourismBooking() {
  const [form, setForm] = useState(EMPTY);
  const [guests, setGuests] = useState(2);
  const [loading, setLoading] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [error, setError] = useState("");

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
      const data = await response.json();
      if (!response.ok) return setError(data.error || "Could not send your request.");
      setReference(data.bookingNumber || data.booking?.bookingNumber || "");
    } catch {
      setError("Could not reach the server. Please try again.");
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
            Walk through our orchard in Chopal. What is on the trees depends on the season.
          </p>
          <p className="mt-4 text-lg font-bold">₹{TOUR_PRICE_PER_GUEST} per guest</p>
          <p className="text-sm text-mist-700">You do not pay online when you request a visit.</p>
        </div>

        {reference !== null ? (
          <div className="notice-success" role="status">
            <h3 className="text-xl">Request received</h3>
            {reference && <p className="mt-2 font-bold">Reference: {reference}</p>}
            <p className="mt-2">
              {guests} guest(s) on {form.visitDate}. We will contact you to confirm.
            </p>
          </div>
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
                min={new Date().toISOString().split("T")[0]}
                {...bind("visitDate")}
              />
              <Field
                id="tour-guests"
                label="Guests"
                type="number"
                min={1}
                max={20}
                value={guests}
                onChange={(e) => setGuests(parseInt(e.target.value) || 1)}
              />
            </div>
            <div>
              <label htmlFor="tour-slot" className="label">
                Time
              </label>
              <select id="tour-slot" className="input" {...bind("tourSlot")}>
                <option value="MORNING_9AM">Morning, 9:00 AM</option>
                <option value="AFTERNOON_2PM">Afternoon, 2:00 PM</option>
                <option value="SUNSET_5PM">Sunset, 5:00 PM</option>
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
