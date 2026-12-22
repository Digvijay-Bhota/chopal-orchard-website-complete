"use client";

import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import Field from "@/components/Field";
import { statusLabel } from "@/lib/orderStatus";
import { whatsappLink } from "@/lib/site";

/** Fills the order number from ?order=. On its own, so the form stays in the static page. */
function OrderFromLink({ onFound }: { onFound: (orderNumber: string) => void }) {
  const order = useSearchParams().get("order");
  useEffect(() => {
    if (order) onFound(order.slice(0, 60));
  }, [order, onFound]);
  return null;
}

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
    // Only reads, so a stuck request can safely be dropped and tried again.
    const abort = new AbortController();
    const giveUp = window.setTimeout(() => abort.abort(), 20_000);
    try {
      const response = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
        signal: abort.signal,
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.status) setResult(data);
      else setMessage(data?.error || "Could not check your order. Please try again.");
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      window.clearTimeout(giveUp);
      setBusy(false);
    }
  }

  return (
    <>
      <Suspense>
        <OrderFromLink onFound={setOrderNumber} />
      </Suspense>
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
            className="link inline-flex min-h-12 items-center"
            href={whatsappLink("Hi! I need help finding my order.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get help on WhatsApp
          </a>
        </div>
      )}

      {/* Stays on the page, so a new result is read out. */}
      <div role="status">
        {result && (
          <div className="card mt-4">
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
      </div>
    </>
  );
}
