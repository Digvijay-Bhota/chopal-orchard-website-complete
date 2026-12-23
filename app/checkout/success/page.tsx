"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import CopyOrderNumber from "@/components/CopyOrderNumber";
import { statusLabel } from "@/lib/orderStatus";
import { whatsappLink } from "@/lib/site";

interface Order {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: string | number;
  shippingCost?: string | number;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingPhone: string;
  deliveryDate: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  items?: { id: string; quantityKg: string | number; product?: { name: string } | null }[] | null;
}

const FINAL = ["DELIVERED", "CANCELLED", "REFUNDED"];
// While a payment is unconfirmed: check often at first, then less often.
const QUICK_MS = 10_000;
const SLOW_MS = 60_000;
const SLOW_AFTER_MS = 3 * 60_000;
const STILL_UNCONFIRMED = "Your payment is still not confirmed.";
const money = (value: string | number) => `₹${Number(value).toLocaleString("en-IN")}`;

function headline(order: Order) {
  if (order.status === "CANCELLED") return "Order cancelled";
  if (order.status === "REFUNDED") return "Order refunded";
  if (order.paymentStatus !== "COMPLETED") return "Confirming your payment";
  if (order.status === "SHIPPED") return "Your order has been sent";
  if (order.status === "OUT_FOR_DELIVERY") return "Your order is out for delivery";
  if (order.status === "DELIVERED") return "Your order has been delivered";
  return "Thank you, your order is in";
}

function Success() {
  const orderId = useSearchParams().get("orderId");
  const [order, setOrder] = useState<Order | null>(null);
  const [failed, setFailed] = useState(!orderId);

  const [checking, setChecking] = useState(false);
  const [slow, setSlow] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (!orderId || inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    // Give up on a stuck request, so it cannot block later checks.
    const abort = new AbortController();
    const giveUp = window.setTimeout(() => abort.abort(), 15_000);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        cache: "no-store",
        signal: abort.signal,
      });
      const data = await response.json();
      if (!response.ok || !data?.order) throw new Error("Order not available");
      setOrder(data.order);
      setFailed(false);
    } catch (error) {
      console.error("[CUSTOMER_ORDER_FETCH_ERROR]", error);
      setFailed(true);
    } finally {
      window.clearTimeout(giveUp);
      inFlight.current = false;
      setChecking(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const stopped = order?.status === "CANCELLED" || order?.status === "REFUNDED";
  const unpaid = !!order && !stopped && order.paymentStatus !== "COMPLETED";
  // Only an unconfirmed (or not yet loaded) order is checked on a timer.
  const waiting = !!orderId && (!order || unpaid);
  const final = !!order && FINAL.includes(order.status);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(load, slow ? SLOW_MS : QUICK_MS);
    return () => window.clearInterval(timer);
  }, [waiting, slow, load]);

  useEffect(() => {
    if (final) return;
    const onShow = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [final, load]);

  const help = (
    <a
      className="btn-whatsapp"
      href={whatsappLink(`Hi! I need help with order ${order?.orderNumber ?? ""}`.trim())}
      target="_blank"
      rel="noopener noreferrer"
    >
      Get help on WhatsApp
    </a>
  );

  const stillUnconfirmed = unpaid && slow;
  // Always on the page, so that a change of state is read out, once.
  const announce = (
    <p role="status" className="sr-only">
      {order && (stillUnconfirmed ? `${STILL_UNCONFIRMED} Do not pay again.` : headline(order))}
    </p>
  );

  // A later refresh failing should not hide an order already on screen.
  if (!order) {
    if (!failed) {
      return (
        <div className="space-y-4">
          {announce}
          <h1 className="sr-only">Your order</h1>
          <p role="status" className="sr-only">
            Loading your order…
          </p>
          <div className="skeleton h-10" />
          <div className="skeleton h-48" />
        </div>
      );
    }
    return (
      <div className="card text-center">
        {announce}
        <h1 className="page-title">We could not show your order</h1>
        <p className="lead mx-auto">
          If money was taken from your account, do not pay again. Check your connection and try again, or
          message us and we will check.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {orderId && (
            <button type="button" onClick={load} className="btn-primary" disabled={checking}>
              {checking ? "Checking…" : "Try again"}
            </button>
          )}
          {help}
          <Link href="/" className="btn-outline">
            Back to the shop
          </Link>
        </div>
      </div>
    );
  }

  const notSentYet = !unpaid && ["PENDING", "CONFIRMED", "PROCESSING", "PACKED"].includes(order.status);
  // The phone number is never put in a link: the visitor types it.
  const trackHref = `/track?order=${encodeURIComponent(order.orderNumber)}`;

  return (
    <div className="space-y-4">
      {announce}
      <div className="text-center">
        <h1 className="page-title text-balance">{headline(order)}</h1>
        <p className="mt-3 text-mist-600">Order number</p>
        <p className="select-all break-words font-mono text-lg font-bold">{order.orderNumber}</p>
        <CopyOrderNumber value={order.orderNumber}>
          <Link href={trackHref} className="btn-outline">
            Track this order
          </Link>
        </CopyOrderNumber>
      </div>

      {unpaid && !slow && (
        <p className="notice-warn">
          We are still confirming your payment. Do not pay again. This page updates by itself.
        </p>
      )}
      {stillUnconfirmed && (
        <div className="notice-warn">
          <p className="text-base font-bold">{STILL_UNCONFIRMED}</p>
          <p className="mt-1">
            Do not pay again. Message us with your order number and we will check. This page keeps checking.
          </p>
          <div className="mt-3">{help}</div>
        </div>
      )}
      {order.status === "CANCELLED" && (
        <p className="notice-error">
          If money was taken from your account, message us with your order number.
        </p>
      )}

      {notSentYet && (
        <section className="card">
          <h2 className="text-xl">What happens next</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-mist-700">
            <li>Save your order number.</li>
            <li>We prepare your box at the orchard and send it to you.</li>
            <li>
              Check progress any time on{" "}
              <Link href={trackHref} className="link">
                Track my order
              </Link>{" "}
              with your order number and phone.
            </li>
          </ol>
        </section>
      )}

      <section className="card">
        <h2 className="text-xl">Your order</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-mist-600">Status</dt>
            <dd className="text-right font-semibold">{statusLabel(order.status)}</dd>
          </div>
          {order.items?.map((item) => (
            <div key={item.id} className="flex justify-between gap-4">
              <dt className="min-w-0 break-words text-mist-600">{item.product?.name ?? "Apples"}</dt>
              <dd className="shrink-0">{Number(item.quantityKg)} kg</dd>
            </div>
          ))}
          {Number(order.shippingCost) > 0 && (
            <div className="flex justify-between gap-4">
              <dt className="text-mist-600">Delivery</dt>
              <dd className="shrink-0">{money(order.shippingCost!)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-mist-200 pt-2 text-base font-bold">
            <dt>Total</dt>
            <dd>{money(order.total)}</dd>
          </div>
        </dl>

        <h3 className="mt-5 text-lg">Delivery to</h3>
        <address className="mt-1 break-words text-sm not-italic text-mist-700">
          {order.shippingName}
          <br />
          {order.shippingAddress}
          <br />
          {order.shippingCity}, {order.shippingState} {order.shippingPincode}
          <br />
          {order.shippingPhone}
        </address>

        {order.deliveryDate && (
          <p className="mt-3 text-sm">
            Delivery date:{" "}
            {new Date(order.deliveryDate).toLocaleDateString("en-IN", { dateStyle: "long" })}
          </p>
        )}
        {order.trackingNumber && (
          <p className="mt-3 break-all text-sm">Tracking number: {order.trackingNumber}</p>
        )}
        {order.trackingUrl?.startsWith("https://") && (
          <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="btn-outline mt-3">
            Track shipment
          </a>
        )}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link href="/" className="btn-primary">
          Back to the shop
        </Link>
        {!stillUnconfirmed && help}
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <main className="wrap section max-w-xl">
      <Suspense fallback={<div className="skeleton h-48" />}>
        <Success />
      </Suspense>
    </main>
  );
}
