"use client";

/** Farm stay request, saved through `/api/farm-stays`. Nothing is paid online. */

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import FormError from "@/components/FormError";
import SentNotice from "@/components/SentNotice";
import { useToday } from "@/components/useToday";
import { earliestCheckIn, guestLimits, MAX_NIGHTS, STAY_PRICES, STAY_TYPES, type StayType } from "@/lib/farmStay";
import { calendarDate } from "@/lib/format";

const EMPTY = { guestName: "", guestPhone: "", guestEmail: "", checkIn: "", nights: "1", specialRequests: "" };

export default function FarmStayForm() {
  const [form, setForm] = useState(EMPTY);
  const [stayType, setStayType] = useState<StayType>("ROOM");
  // Kept as typed, so the box can be emptied while writing a number.
  const [guests, setGuests] = useState("2");
  const [meals, setMeals] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  // The orchard's today: the server refuses dates before it.
  const today = useToday("Asia/Kolkata");
  const { min, max } = guestLimits(stayType);

  const bind = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });

  function changeType(next: StayType) {
    setStayType(next);
    const limits = guestLimits(next);
    if (Number(guests) < limits.min || Number(guests) > limits.max) setGuests(String(limits.min));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/farm-stays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          nights: Number(form.nights),
          stayType,
          guestCount: Number(guests),
          mealsWanted: meals,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) return setError(data?.error || "Could not send your request. Please try again.");
      setReference(data.requestNumber);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (reference) {
    return (
      <SentNotice title="Stay request received" className="mt-6 max-w-xl">
        <p className="mt-2 font-bold">Reference: {reference}</p>
        <p className="mt-2">
          {STAY_TYPES[stayType]}, {guests} {guests === "1" ? "person" : "people"}, {form.nights}{" "}
          {form.nights === "1" ? "night" : "nights"} from {calendarDate(form.checkIn)}.
        </p>
        <p className="mt-2">This is not confirmed yet. It is confirmed only when we contact you.</p>
      </SentNotice>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-6 max-w-xl space-y-4" aria-label="Request a stay">
      <h3 className="text-xl">Request a stay</h3>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-3">
        <div>
          <label htmlFor="stay-type" className="label">
            Stay
          </label>
          <select id="stay-type" className="input" value={stayType} onChange={(e) => changeType(e.target.value as StayType)}>
            {Object.entries(STAY_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Field
          id="stay-guests"
          label="People"
          type="number"
          min={min}
          max={max}
          required
          hint={`${min} to ${max}`}
          value={guests}
          onChange={(e) => setGuests(e.target.value)}
        />
      </div>
      {/* The date is wider, or its year is cut off on a narrow phone. */}
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-3">
        <Field
          id="stay-check-in"
          label="Check-in date"
          type="date"
          required
          min={today && earliestCheckIn(today)}
          {...bind("checkIn")}
        />
        <div>
          <label htmlFor="stay-nights" className="label">
            Nights
          </label>
          <select id="stay-nights" className="input" {...bind("nights")}>
            {Array.from({ length: MAX_NIGHTS }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-ruby-700" checked={meals} onChange={(e) => setMeals(e.target.checked)} />
        We would like meals
      </label>
      <p className="text-sm text-mist-700" aria-live="polite">
        {STAY_TYPES[stayType]}: {stayType === "ROOM" ? STAY_PRICES.room : STAY_PRICES.hall}.
        {meals && ` Meals: ${STAY_PRICES.meals}.`} We agree the final price when we confirm. You pay nothing online.
      </p>
      <Field id="stay-name" label="Full name" autoComplete="name" required maxLength={100} {...bind("guestName")} />
      <Field id="stay-phone" label="Phone number" type="tel" autoComplete="tel" required maxLength={25} {...bind("guestPhone")} />
      <Field id="stay-email" label="Email address" type="email" autoComplete="email" required maxLength={254} {...bind("guestEmail")} />
      <div>
        <label htmlFor="stay-note" className="label">
          Anything else (optional)
        </label>
        <textarea id="stay-note" rows={3} className="input" maxLength={1000} {...bind("specialRequests")} />
      </div>
      {error && <FormError message={error} ask="Hi! I need help requesting a farm stay." />}
      <button type="submit" className="btn-primary w-full" disabled={loading}>
        {loading ? "Sending…" : "Request stay"}
      </button>
    </form>
  );
}
