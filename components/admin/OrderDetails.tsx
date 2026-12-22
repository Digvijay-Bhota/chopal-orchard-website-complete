"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import Field from "@/components/Field";
import { rupees } from "@/lib/format";
import { telHref, whatsappHref } from "@/lib/phone";
import { OrderSummary, type Order } from "./OrderSummary";

const deliveryFields = (order: Order) => ({
  deliveryDate: order.deliveryDate?.slice(0, 10) ?? "",
  trackingNumber: order.trackingNumber ?? "",
  trackingUrl: order.trackingUrl ?? "",
  notes: order.notes ?? "",
});

/** One order in full: refund, address, items and delivery form. */
export default function OrderDetails({
  order,
  statusSelect,
  errorBox,
  onError,
  onChange,
  onBack,
}: {
  order: Order;
  statusSelect: ReactNode;
  errorBox: ReactNode;
  onError: (message: string) => void;
  onChange: (order: Partial<Order> & { id: string }) => void;
  onBack: () => void;
}) {
  const [fields, setFields] = useState(() => deliveryFields(order));
  const [saving, setSaving] = useState(false);
  const phone = order.shippingPhone || order.guestPhone;
  const whatsapp = phone && whatsappHref(phone, `Hello, this is Chopal Apple Orchard about your order ${order.orderNumber}.`);
  const money = (amount: string | number) => rupees(Number(amount));

  const bind = (name: keyof typeof fields) => ({
    value: fields[name],
    onChange: (event: { target: { value: string } }) => setFields({ ...fields, [name]: event.target.value }),
  });

  async function send(url: string, body: object, failure: string) {
    onError("");
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || failure);
      onChange(data.order);
      return data.order as Order;
    } catch (error) {
      console.error(error);
      onError(error instanceof Error ? error.message : failure);
    }
  }

  function markRefundDone() {
    if (!window.confirm("Have you already made this refund in Razorpay?")) return;
    send(`/api/orders/${order.id}`, { refundDone: true }, "Could not record the refund.");
  }

  async function saveDelivery() {
    setSaving(true);
    const saved = await send(
      `/api/orders/${order.id}/delivery`,
      {
        deliveryDate: fields.deliveryDate || null,
        trackingNumber: fields.trackingNumber.trim() || null,
        trackingUrl: fields.trackingUrl.trim() || null,
        notes: fields.notes.trim() || null,
      },
      "Failed to update delivery information."
    );
    if (saved) setFields(deliveryFields(saved));
    setSaving(false);
  }

  return (
    <main className="wrap max-w-2xl py-6">
      <button type="button" className="btn-outline" onClick={onBack}>
        Back to orders
      </button>
      <h1 className="page-title mt-4">Order details</h1>
      {errorBox}

      <section className="card mt-4">
        <OrderSummary order={order} />
        {order.refundRequired && (
          <button type="button" className="btn-danger mt-3 w-full" onClick={markRefundDone}>
            Mark refund done
          </button>
        )}
        {statusSelect}
        {/* A new tab, so this screen stays as it is while you print. */}
        <Link href={`/admin/orders/${order.id}/slip`} target="_blank" className="btn-outline mt-3 w-full">
          Packing slip
        </Link>
        {order.paymentId && <p className="mt-3 break-all text-sm">Payment ID: {order.paymentId}</p>}
        {order.paymentMethod && <p className="text-sm">Payment method: {order.paymentMethod}</p>}
      </section>

      <section className="card mt-4">
        <h2 className="text-lg">Ship to</h2>
        <address className="mt-2 break-words text-sm not-italic leading-relaxed">
          {order.shippingName}
          <br />
          {order.shippingAddress}
          <br />
          {order.shippingCity}, {order.shippingState} {order.shippingPincode}
        </address>
        {order.guestEmail && <p className="mt-2 break-all text-sm">{order.guestEmail}</p>}
        {phone && (
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={telHref(phone)} className="btn-outline flex-1 px-4">
              Call {phone}
            </a>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-whatsapp flex-1 px-4">
                WhatsApp
              </a>
            )}
          </div>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="text-lg">Items</h2>
        {order.items.length === 0 && <p className="mt-2 text-sm">No items found.</p>}
        <ul className="mt-2 divide-y divide-mist-200">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2 text-sm">
              <span>
                {item.product.name}, {Number(item.quantityKg)} kg at {money(item.unitPrice)}
                {item.batchCode && <span className="block text-mist-600">Batch {item.batchCode}</span>}
              </span>
              <span className="shrink-0 font-semibold">{money(item.totalPrice)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 space-y-1 border-t border-mist-200 pt-2 text-sm">
          {[
            ["Subtotal", order.subtotal],
            ["Shipping", order.shippingCost],
            ["Tax", order.tax],
            ["Total", order.total],
          ].map(([label, amount]) => (
            <div key={label} className="flex justify-between">
              <dt>{label}</dt>
              <dd>{money(amount)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <form
        className="card mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          saveDelivery();
        }}
      >
        <h2 className="text-lg">Delivery information</h2>
        <Field id="delivery-date" type="date" label="Delivery date" {...bind("deliveryDate")} />
        <Field id="tracking-number" label="Tracking number" {...bind("trackingNumber")} />
        <Field id="tracking-url" type="url" label="Tracking link" placeholder="https://" {...bind("trackingUrl")} />
        <div>
          <label htmlFor="order-notes" className="label">
            Notes
          </label>
          <textarea id="order-notes" rows={4} className="input" {...bind("notes")} />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={saving}>
          {saving ? "Saving…" : "Save delivery information"}
        </button>
      </form>
    </main>
  );
}
