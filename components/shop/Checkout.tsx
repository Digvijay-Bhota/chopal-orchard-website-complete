"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import Field from "@/components/Field";
import { BOX_SIZES_KG, MAX_BOXES } from "@/lib/boxes";
import {
  CHECKOUT_FIELDS,
  EMPTY_DETAILS,
  validateDetails,
  type DetailErrors,
  type Details,
} from "@/lib/checkoutFields";
import { DELIVERY_AREAS, deliveryCharge } from "@/lib/delivery";
import { loadRazorpay } from "@/lib/razorpayScript";
import { whatsappLink } from "@/lib/site";
import { rupees, type Selection } from "./types";

export default function Checkout({
  selection,
  onChange,
}: {
  selection: Selection;
  onChange: (selection: Selection) => void;
}) {
  const router = useRouter();
  const [details, setDetails] = useState<Details>(EMPTY_DETAILS);
  const [errors, setErrors] = useState<DetailErrors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // Set once Razorpay reports success. Never cleared: paying again could charge twice.
  const [confirming, setConfirming] = useState(false);
  // Sent on retry so the server can release this browser's earlier stock hold.
  const previousOrder = useRef<{ dbOrderId: string; razorpayOrderId: string } | null>(null);

  // Fetched when the form opens, so it is usually ready before Pay is pressed.
  useEffect(() => {
    loadRazorpay();
  }, []);

  const { product, boxKg, boxes } = selection;
  const quantityKg = boxKg * boxes;
  const apples = product.pricePerKg * quantityKg;
  const pincode = details.shippingPincode.trim();
  const delivery = deliveryCharge(pincode, quantityKg);
  const outsideArea = /^[0-9]{6}$/.test(pincode) && delivery === null;
  const total = apples + (delivery ?? 0);
  const maxBoxes = Math.max(1, Math.min(MAX_BOXES, Math.floor(product.stockKg / boxKg)));

  async function verify(response: any, dbOrderId: string) {
    const successUrl = (id: string) => `/checkout/success?orderId=${encodeURIComponent(id)}`;
    try {
      const res = await fetch("/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: response?.razorpay_order_id,
          razorpay_payment_id: response?.razorpay_payment_id,
          razorpay_signature: response?.razorpay_signature,
        }),
      });
      const data = await res.json().catch(() => null);

      // Still being captured: the success page keeps checking.
      if (data?.pending) return router.push(successUrl(dbOrderId));

      if (!res.ok || !data?.success) {
        setMessage(data?.error || "We could not verify your payment. Please contact us before paying again.");
        return;
      }
      router.push(successUrl(data.orderId || dbOrderId));
    } catch (error) {
      console.error("[PAYMENT_VERIFICATION_ERROR]", error);
      setMessage("We could not verify your payment. Please contact us before paying again.");
    }
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (confirming || outsideArea) return;
    setMessage("");

    const found = validateDetails(details);
    setErrors(found);
    const firstBad = CHECKOUT_FIELDS.find((field) => found[field.name]);
    if (firstBad) return document.getElementById(firstBad.name)?.focus();

    setBusy(true);
    try {
      // Waits if the script is still on its way, and fetches it again if it failed.
      if (!(await loadRazorpay())) {
        setMessage("Payment has not loaded yet. Check your connection and try again in a moment.");
        return;
      }

      const res = await fetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...details,
          productSlug: product.slug,
          quantityKg,
          previousDbOrderId: previousOrder.current?.dbOrderId,
          previousRazorpayOrderId: previousOrder.current?.razorpayOrderId,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.razorpayOrderId) {
        setMessage(data?.error || "Could not start the payment. Please try again.");
        return;
      }

      previousOrder.current = { dbOrderId: data.dbOrderId, razorpayOrderId: data.razorpayOrderId };

      const razorpay = new (window as any).Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "Chopal Apple Orchard",
        description: `${product.name}, ${boxes} × ${boxKg} kg`,
        order_id: data.razorpayOrderId,
        // Seconds. Matches the 15 minute stock hold on the server.
        timeout: 900,
        prefill: { name: details.guestName, email: details.guestEmail, contact: details.guestPhone },
        handler: (response: any) => {
          // An earlier failed try in the same window no longer applies.
          setMessage("");
          setConfirming(true);
          verify(response, data.dbOrderId);
        },
        theme: { color: "#a82626" },
      });
      razorpay.on("payment.failed", (response: any) => {
        setMessage(response?.error?.description || "Payment failed. Please try again.");
      });
      razorpay.open();
    } catch (error) {
      console.error("[PAYMENT_TRIGGER_ERROR]", error);
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="checkout" onSubmit={pay} noValidate className="mt-8 grid items-start gap-6 lg:grid-cols-5">
      <div className="card min-w-0 lg:col-span-3">
        <h3 id="checkout-heading" tabIndex={-1} className="text-2xl">
          Delivery details
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {CHECKOUT_FIELDS.map((field) => (
            <div key={field.name} className={field.name === "shippingAddress" ? "sm:col-span-2" : ""}>
              <Field
                id={field.name}
                name={field.name}
                label={field.label}
                type={field.type}
                autoComplete={field.autoComplete}
                inputMode={field.name === "shippingPincode" ? "numeric" : undefined}
                required
                error={errors[field.name]}
                value={details[field.name]}
                onChange={(e) => {
                  setDetails({ ...details, [field.name]: e.target.value });
                  setErrors({ ...errors, [field.name]: undefined });
                }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="card min-w-0 lg:col-span-2">
        <h3 className="text-2xl">Order summary</h3>
        <p className="mt-1 break-words font-semibold">{product.name}</p>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="label">
            Box size
            <select
              value={boxKg}
              disabled={confirming}
              onChange={(e) => onChange({ product, boxKg: Number(e.target.value), boxes: 1 })}
              className="input mt-1.5"
            >
              {BOX_SIZES_KG.filter((kg) => kg <= product.stockKg).map((kg) => (
                <option key={kg} value={kg}>
                  {kg} kg
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Boxes
            <select
              value={boxes}
              disabled={confirming}
              onChange={(e) => onChange({ product, boxKg, boxes: Number(e.target.value) })}
              className="input mt-1.5"
            >
              {Array.from({ length: maxBoxes }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <dl className="mt-2 space-y-2 text-sm" aria-live="polite">
          <div className="flex justify-between">
            <dt className="text-mist-600">
              {quantityKg} kg at {rupees(product.pricePerKg)} per kg
            </dt>
            <dd>{rupees(apples)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mist-600">Delivery</dt>
            <dd className="text-right">
              {delivery !== null ? rupees(delivery) : outsideArea ? "Not available" : "Enter your pincode"}
            </dd>
          </div>
          <div className="flex justify-between border-t border-mist-200 pt-2 text-lg font-bold">
            <dt>{delivery === null ? "Total before delivery" : "Total"}</dt>
            <dd>{rupees(total)}</dd>
          </div>
        </dl>
        <p className="mt-1 text-xs text-mist-600">We deliver to {DELIVERY_AREAS}.</p>
        {outsideArea && (
          <p role="alert" className="notice-error mt-4">
            We do not deliver to {pincode} yet. Message us on WhatsApp and we will see what we can do.
          </p>
        )}

        {message && (
          <p role="alert" className="notice-error mt-4">
            {message}
          </p>
        )}
        {confirming && message && previousOrder.current && (
          <a className="btn-outline mt-3 w-full" href={`/checkout/success?orderId=${previousOrder.current.dbOrderId}`}>
            Check my order
          </a>
        )}
        {Object.values(errors).some(Boolean) && (
          <p role="alert" className="notice-error mt-4">
            Please fix the fields marked above.
          </p>
        )}

        <p role="status" className="sr-only">
          {confirming && !message ? "Confirming your payment. Please wait." : ""}
        </p>
        <button
          type="submit"
          disabled={busy || confirming || outsideArea || quantityKg > product.stockKg}
          className="btn-primary mt-4 w-full"
        >
          {(busy || (confirming && !message)) && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {confirming ? "Confirming payment" : delivery === null ? "Pay now" : `Pay ${rupees(total)}`}
        </button>
        <a
          href={whatsappLink(
            confirming
              ? "Hi! I paid for an apple order and need help confirming it."
              : `Hi! I want to order ${boxes} × ${boxKg} kg of ${product.name} apples.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-whatsapp mt-3 w-full"
        >
          <MessageCircle className="h-4 w-4" aria-hidden />{" "}
          {confirming ? "Get payment help" : "Order on WhatsApp"}
        </a>
        <p className="mt-3 text-xs text-mist-600">
          See our <a className="underline" href="/shipping">shipping</a>,{" "}
          <a className="underline" href="/refund">refund</a> and{" "}
          <a className="underline" href="/terms">terms</a> pages.
        </p>
      </div>
    </form>
  );
}
