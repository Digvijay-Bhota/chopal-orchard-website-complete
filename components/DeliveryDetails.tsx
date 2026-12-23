"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Field from "@/components/Field";

interface Details {
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingPhone: string;
  guestEmail: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
}

/** Name, address and tracking, shown only after the order's phone number is typed. Kept in memory only. */
export default function DeliveryDetails({ orderId }: { orderId: string }) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // The form goes away, so focus moves to what replaced it.
  useEffect(() => {
    if (details) heading.current?.focus();
  }, [details]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (phone.replace(/\D/g, "").length < 10) {
      setError("Enter the 10 digit phone number.");
      return document.getElementById("details-phone")?.focus();
    }

    setBusy(true);
    const abort = new AbortController();
    const giveUp = window.setTimeout(() => abort.abort(), 20_000);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/details`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
        cache: "no-store",
        signal: abort.signal,
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.shippingName) {
        setDetails(data);
        setPhone("");
      } else {
        setError(data?.error || "Could not show the details. Please try again.");
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      window.clearTimeout(giveUp);
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 ref={heading} tabIndex={-1} className="text-xl">
        Delivery details
      </h2>
      {details ? (
        <>
          <address className="mt-3 break-words text-sm not-italic text-mist-700">
            {details.shippingName}
            <br />
            {details.shippingAddress}
            <br />
            {details.shippingCity}, {details.shippingState} {details.shippingPincode}
            <br />
            {details.shippingPhone}
            {details.guestEmail && (
              <>
                <br />
                <span className="break-all">{details.guestEmail}</span>
              </>
            )}
          </address>
          {details.trackingNumber && (
            <p className="mt-3 break-all text-sm">Tracking number: {details.trackingNumber}</p>
          )}
          {details.trackingUrl && (
            <a href={details.trackingUrl} target="_blank" rel="noopener noreferrer" className="btn-outline mt-3">
              Track shipment
            </a>
          )}
        </>
      ) : (
        <form onSubmit={submit} noValidate className="mt-3 space-y-3">
          <p className="text-sm text-mist-600">To see your name, address and tracking, enter your phone number.</p>
          <div>
            <Field
              id="details-phone"
              label="Phone number used for the order"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "details-phone-error" : undefined}
            />
            {error && (
              <p id="details-phone-error" role="alert" className="field-error">
                {error}
              </p>
            )}
          </div>
          <button type="submit" className="btn-outline w-full" disabled={busy}>
            {busy ? "Checking…" : "Show delivery details"}
          </button>
        </form>
      )}
    </section>
  );
}
