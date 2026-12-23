"use client";

/** Wholesale enquiry, saved through `/api/b2b`. */

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import FormError from "@/components/FormError";
import PausedNotice from "@/components/PausedNotice";
import SentNotice from "@/components/SentNotice";
import { useToday } from "@/components/useToday";
import { BUSINESS_TYPES, FREQUENCIES, PACKAGING, VARIETIES } from "@/lib/enquiry";
import { whatsappLink } from "@/lib/site";

function Select({ id, label, options, ...props }: { id: string; label: string; options: string[][] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} className="input" {...props}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function B2BInquiryForm({ paused = false }: { paused?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [number, setNumber] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [varietyError, setVarietyError] = useState("");
  const today = useToday();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();

    const varieties = data.getAll("varieties");
    setVarietyError(varieties.length ? "" : "Choose at least one variety.");
    if (!varieties.length) {
      return event.currentTarget.querySelector<HTMLInputElement>('[name="varieties"]')?.focus();
    }

    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/b2b", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: text("companyName"),
          contactName: text("contactName"),
          email: text("email"),
          phone: text("phone"),
          designation: text("designation"),
          businessType: text("businessType"),
          annualVolumeKg: Number(text("annualVolumeKg")),
          targetPrice: text("targetPrice") ? Number(text("targetPrice")) : null,
          varieties,
          deliveryCity: text("deliveryCity"),
          deliveryState: text("deliveryState"),
          deliveryPincode: text("deliveryPincode"),
          packagingType: text("packagingType"),
          deliveryFrequency: text("deliveryFrequency"),
          startDate: text("startDate") || null,
          contractMonths: Number(text("contractMonths")) || 12,
          specialRequirements: text("specialRequirements"),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) return setError(result?.error || "Could not send your enquiry. Please try again.");
      setNumber(result.inquiryNumber || "");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="b2b" className="section">
      <div className="wrap max-w-2xl">
        <p className="eyebrow">Wholesale</p>
        <h2 className="section-title">Buying in bulk?</h2>
        <p className="lead">Tell us what you need and we will contact you.</p>

        {paused ? (
          <PausedNotice
            title="Wholesale enquiries are paused for now."
            ask="Hi! I would like to buy apples in bulk."
            className="mt-8"
          />
        ) : number !== null ? (
          <SentNotice title="Enquiry sent" className="mt-8">
            {number && <p className="mt-2 font-bold">Enquiry number: {number}</p>}
            <p className="mt-2">We will review it and get back to you.</p>
            <a
              className="btn-whatsapp mt-4"
              href={whatsappLink(`Hi, I sent wholesale enquiry ${number}.`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Message us on WhatsApp
            </a>
          </SentNotice>
        ) : (
          <form onSubmit={submit} className="card mt-8 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="b2b-companyName" name="companyName" label="Company name" autoComplete="organization" required minLength={2} />
              <Field id="b2b-contactName" name="contactName" label="Your name" autoComplete="name" required minLength={2} />
              <Field id="b2b-email" name="email" type="email" label="Email" autoComplete="email" required />
              <Field id="b2b-phone" name="phone" type="tel" label="Phone" autoComplete="tel" required minLength={10} />
              <Select id="b2b-businessType" name="businessType" label="Business type" options={Object.entries(BUSINESS_TYPES)} />
              <Field id="b2b-annualVolumeKg" name="annualVolumeKg" type="number" label="Apples per year (kg)" inputMode="numeric" required min={1} />
              <Field id="b2b-deliveryCity" name="deliveryCity" label="Delivery city" required minLength={2} />
              <Field id="b2b-deliveryState" name="deliveryState" label="Delivery state" required minLength={2} />
              <Field id="b2b-deliveryPincode" name="deliveryPincode" label="Pincode" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} />
            </div>

            <fieldset aria-describedby={varietyError ? "b2b-varieties-error" : undefined}>
              <legend className="label">Varieties</legend>
              <div className="flex flex-wrap gap-2">
                {Object.entries(VARIETIES).map(([value, label]) => (
                  <label key={value} className="flex min-h-12 items-center gap-2 rounded-xl border border-mist-300 px-4 text-sm">
                    <input type="checkbox" name="varieties" value={value} className="h-5 w-5 accent-ruby-700" />
                    {label}
                  </label>
                ))}
              </div>
              {varietyError && (
                <p id="b2b-varieties-error" role="alert" className="field-error">
                  {varietyError}
                </p>
              )}
            </fieldset>

            {/* Open the section if the browser rejects a field inside it. */}
            <details
              className="rounded-xl border border-mist-200 px-4 py-1"
              onInvalidCapture={(event) => (event.currentTarget.open = true)}
            >
              <summary className="cursor-pointer py-3 text-sm font-semibold">More details (optional)</summary>
              <div className="mb-3 mt-1 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select id="b2b-packagingType" name="packagingType" label="Packaging" options={Object.entries(PACKAGING)} />
                <Select id="b2b-deliveryFrequency" name="deliveryFrequency" label="How often" options={Object.entries(FREQUENCIES)} />
                <Field id="b2b-startDate" name="startDate" type="date" label="Start date" min={today} />
                <Field id="b2b-contractMonths" name="contractMonths" type="number" label="Months" min={1} max={36} />
                <Field id="b2b-targetPrice" name="targetPrice" type="number" label="Target price per kg (₹)" min={0.01} step="0.01" />
                <Field id="b2b-designation" name="designation" label="Your role" />
                <div className="sm:col-span-2">
                  <label htmlFor="b2b-specialRequirements" className="label">
                    Anything else
                  </label>
                  <textarea id="b2b-specialRequirements" name="specialRequirements" rows={3} className="input" />
                </div>
              </div>
            </details>

            {error && <FormError message={error} ask="Hi! I need help with a wholesale enquiry." />}
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? "Sending…" : "Send enquiry"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
