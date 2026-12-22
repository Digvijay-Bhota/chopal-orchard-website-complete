"use client";

import { FormEvent, useState } from "react";
import Field from "@/components/Field";
import { statusLabel } from "@/lib/orderStatus";
import { whatsappLink } from "@/lib/site";

export default function TrackForm() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ orderNumber?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ status: string; trackingUrl: string | null } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setResult(null);

    const found = {
      orderNumber: orderNumber.trim() ? undefined : "Enter your order number.",
      phone: phone.replace(/\D/g, "").length >= 10 ? undefined : "Enter the 10 digit phone number.",
    };
    setErrors(found);
    if (found.orderNumber || found.phone) {
      return document.getElementById(found.orderNumber ? "track-order" : "track-phone")?.focus();
    }

    setBusy(true);
    try {
      const response = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const data = await response.json();
      if (response.ok) setResult(data);
      else setMessage(data.error || "Could not check your order.");
    } catch {
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="card mt-6 space-y-4">
        <Field
          id="track-order"
          label="Order number"
          hint="Starts with CHP-ORD"
          autoCapitalize="characters"
          autoComplete="off"
          value={orderNumber}
          error={errors.orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
        />
        <Field
          id="track-phone"
          label="Phone number"
          type="tel"
          autoComplete="tel"
          value={phone}
          error={errors.phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Checking…" : "Check order"}
        </button>
      </form>

      {message && (
        <div role="alert" className="notice-error mt-4">
          <p>{message}</p>
          <a
            className="link mt-2 inline-block"
            href={whatsappLink("Hi! I need help finding my order.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get help on WhatsApp
          </a>
        </div>
      )}

      {result && (
        <div className="card mt-4" role="status">
          <p className="text-sm text-mist-600">Status</p>
          <p className="text-2xl font-bold">{statusLabel(result.status)}</p>
          {result.trackingUrl ? (
            <a href={result.trackingUrl} target="_blank" rel="noopener noreferrer" className="btn-outline mt-3">
              Track shipment
            </a>
          ) : (
            <p className="mt-2 text-sm text-mist-600">No tracking link yet.</p>
          )}
        </div>
      )}
    </>
  );
}
