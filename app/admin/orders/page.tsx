"use client";

import { useEffect, useState } from "react";
import Field from "@/components/Field";
import { statusLabel } from "@/lib/orderStatus";

type OrderItem = {
  id: string;
  batchCode: string | null;
  quantityKg: string | number;
  unitPrice: string | number;
  totalPrice: string | number;
  product: {
    id: string;
    name: string;
    variety: string;
  };
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  refundRequired?: boolean;
  refundReason?: string | null;
  paymentId: string | null;
  paymentMethod: string | null;
  subtotal: string | number;
  shippingCost: string | number;
  tax: string | number;
  total: string | number;
  currency: string;
  guestName: string | null;
  guestEmail: string | null;
  guestPhone: string | null;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingPhone: string;
  deliveryDate: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;

  user?: {
    firstName?: string;
    lastName?: string;
    email?: string;
  } | null;

  items: OrderItem[];
};

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["CANCELLED"],

  CONFIRMED: [
    "PROCESSING",
    "CANCELLED",
  ],

  PROCESSING: [
    "PACKED",
    "CANCELLED",
  ],

  PACKED: [
    "SHIPPED",
    "CANCELLED",
  ],

  SHIPPED: [
    "OUT_FOR_DELIVERY",
  ],

  OUT_FOR_DELIVERY: [
    "DELIVERED",
  ],

  DELIVERED: [],

  CANCELLED: [],

  REFUNDED: [],
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] =
    useState<Order | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [updatingOrderId, setUpdatingOrderId] =
    useState<string | null>(null);

  const [savingDelivery, setSavingDelivery] =
    useState(false);

  const [deliveryDate, setDeliveryDate] =
    useState("");

  const [trackingNumber, setTrackingNumber] =
    useState("");

  const [trackingUrl, setTrackingUrl] =
    useState("");

  const [notes, setNotes] = useState("");

  async function loadOrders() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/orders");

      if (!response.ok) {
        throw new Error("Failed to load orders");
      }

      const data = await response.json();

      setOrders(data);
    } catch (error) {
      console.error(error);
      setError("Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
  }, []);

  function getCustomerName(order: Order) {
    if (order.guestName) {
      return order.guestName;
    }

    if (order.user) {
      const fullName =
        `${order.user.firstName ?? ""} ${
          order.user.lastName ?? ""
        }`.trim();

      if (fullName) {
        return fullName;
      }

      if (order.user.email) {
        return order.user.email;
      }
    }

    return "Guest";
  }

  function formatMoney(
    amount: string | number,
    currency: string
  ) {
    const numericAmount = Number(amount);

    if (Number.isNaN(numericAmount)) {
      return `${currency} 0.00`;
    }

    return `${currency} ${numericAmount.toFixed(2)}`;
  }

  function getAvailableStatuses(
    currentStatus: string,
    paymentStatus: string
  ) {
    const statuses =
      ALLOWED_TRANSITIONS[currentStatus] || [];

    if (
      currentStatus === "PENDING" &&
      paymentStatus !== "COMPLETED"
    ) {
      return ["CANCELLED"];
    }

    return statuses;
  }

  function populateDeliveryFields(order: Order) {
    if (order.deliveryDate) {
      const date = new Date(order.deliveryDate);

      if (!Number.isNaN(date.getTime())) {
        setDeliveryDate(
          date.toISOString().slice(0, 10)
        );
      } else {
        setDeliveryDate("");
      }
    } else {
      setDeliveryDate("");
    }

    setTrackingNumber(
      order.trackingNumber || ""
    );

    setTrackingUrl(
      order.trackingUrl || ""
    );

    setNotes(order.notes || "");
  }

  async function updateOrderStatus(
    orderId: string,
    status: string
  ) {
    try {
      setError("");
      setUpdatingOrderId(orderId);

      const response = await fetch(
        `/api/orders/${orderId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Failed to update order status"
        );
      }

      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === orderId
            ? {
                ...order,
                status: data.order.status,
                updatedAt:
                  data.order.updatedAt ??
                  order.updatedAt,
              }
            : order
        )
      );

      if (selectedOrder?.id === orderId) {
        setSelectedOrder((current) =>
          current
            ? {
                ...current,
                status: data.order.status,
                updatedAt:
                  data.order.updatedAt ??
                  current.updatedAt,
              }
            : current
        );
      }
    } catch (error) {
      console.error(error);

      setError(
        error instanceof Error
          ? error.message
          : "Failed to update order status."
      );
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function saveDeliveryInformation() {
    if (!selectedOrder) {
      return;
    }

    try {
      setError("");
      setSavingDelivery(true);

      const response = await fetch(
        `/api/orders/${selectedOrder.id}/delivery`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            deliveryDate:
              deliveryDate || null,

            trackingNumber:
              trackingNumber.trim() || null,

            trackingUrl:
              trackingUrl.trim() || null,

            notes:
              notes.trim() || null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Failed to update delivery information"
        );
      }

      const updatedOrder =
        data.order as Order;

      setSelectedOrder(updatedOrder);

      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === updatedOrder.id
            ? updatedOrder
            : order
        )
      );

      populateDeliveryFields(
        updatedOrder
      );

      setError("");
    } catch (error) {
      console.error(error);

      setError(
        error instanceof Error
          ? error.message
          : "Failed to update delivery information."
      );
    } finally {
      setSavingDelivery(false);
    }
  }

  function viewOrder(order: Order) {
    setError("");
    setSelectedOrder(order);
    populateDeliveryFields(order);
    window.scrollTo(0, 0);
  }

  function closeOrderDetails() {
    setSelectedOrder(null);
    setError("");
  }

  async function markRefundDone(order: Order) {
    if (!window.confirm("Have you already made this refund in Razorpay?")) return;
    try {
      setError("");
      const response = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundDone: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not record the refund.");
      const merged = { ...order, ...data.order } as Order;
      setSelectedOrder(merged);
      setOrders((current) => current.map((item) => (item.id === merged.id ? merged : item)));
    } catch (error) {
      console.error(error);
      setError(error instanceof Error ? error.message : "Could not record the refund.");
    }
  }

  const refundWarning = (order: Order) =>
    order.refundRequired && (
      <p className="notice-error mt-3 font-bold">
        REFUND REQUIRED: {order.refundReason}. Refund in the Razorpay dashboard.
      </p>
    );

  const statusSelect = (order: Order) => {
    const statuses = getAvailableStatuses(order.status, order.paymentStatus);
    if (statuses.length === 0) return null;
    return (
      <div className="mt-3">
        <label htmlFor={`status-${order.id}`} className="label">
          Update status
        </label>
        <select
          id={`status-${order.id}`}
          className="input"
          value=""
          disabled={updatingOrderId === order.id}
          onChange={(event) => {
            if (event.target.value) updateOrderStatus(order.id, event.target.value);
          }}
        >
          <option value="">
            {updatingOrderId === order.id ? "Updating…" : "Select next status…"}
          </option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {statusLabel(status)}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const summary = (order: Order) => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="badge">{statusLabel(order.status)}</span>
        <span className={`badge ${order.paymentStatus === "COMPLETED" ? "bg-pine-100 text-pine-900" : ""}`}>
          Payment: {order.paymentStatus}
        </span>
      </div>
      <h2 className="mt-3 text-lg">{getCustomerName(order)}</h2>
      <p className="text-2xl font-bold">{formatMoney(order.total, order.currency || "INR")}</p>
      <p className="break-all font-mono text-xs text-mist-600">{order.orderNumber}</p>
      <p className="text-sm text-mist-600">{new Date(order.createdAt).toLocaleString("en-IN")}</p>
      {refundWarning(order)}
    </>
  );

  const errorBox = error && (
    <p role="alert" className="notice-error sticky top-2 z-10 mt-4">
      {error}
    </p>
  );

  if (selectedOrder) {
    const order = selectedOrder;
    const phone = order.shippingPhone || order.guestPhone;
    const money = (amount: string | number) => formatMoney(amount, order.currency || "INR");

    return (
      <main className="wrap max-w-2xl py-6">
        <button type="button" className="btn-outline" onClick={closeOrderDetails}>
          Back to orders
        </button>
        <h1 className="page-title mt-4">Order details</h1>
        {errorBox}

        <section className="card mt-4">
          {summary(order)}
          {order.refundRequired && (
            <button type="button" className="btn-danger mt-3 w-full" onClick={() => markRefundDone(order)}>
              Mark refund done
            </button>
          )}
          {statusSelect(order)}
          {order.paymentId && <p className="mt-3 break-all text-sm">Payment ID: {order.paymentId}</p>}
          {order.paymentMethod && <p className="text-sm">Payment method: {order.paymentMethod}</p>}
        </section>

        <section className="card mt-4">
          <h2 className="text-lg">Ship to</h2>
          <address className="mt-2 text-sm not-italic leading-relaxed">
            {order.shippingName}
            <br />
            {order.shippingAddress}
            <br />
            {order.shippingCity}, {order.shippingState} {order.shippingPincode}
          </address>
          {order.guestEmail && <p className="mt-2 break-all text-sm">{order.guestEmail}</p>}
          {phone && (
            <a href={`tel:${phone}`} className="btn-outline mt-3 w-full">
              Call {phone}
            </a>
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
            saveDeliveryInformation();
          }}
        >
          <h2 className="text-lg">Delivery information</h2>
          <Field id="delivery-date" type="date" label="Delivery date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
          <Field id="tracking-number" label="Tracking number" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
          <Field id="tracking-url" type="url" label="Tracking link" placeholder="https://" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
          <div>
            <label htmlFor="order-notes" className="label">
              Notes
            </label>
            <textarea id="order-notes" rows={4} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={savingDelivery}>
            {savingDelivery ? "Saving…" : "Save delivery information"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Orders</h1>
      {errorBox}

      {loading && (
        <div role="status" className="mt-4 space-y-3">
          <span className="sr-only">Loading orders…</span>
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      )}
      {!loading && error && orders.length === 0 && (
        <button type="button" className="btn-outline mt-3" onClick={loadOrders}>
          Try again
        </button>
      )}
      {!loading && !error && orders.length === 0 && <p className="notice mt-4">No orders yet.</p>}

      {!loading && (
        <div className="mt-4 space-y-3">
          {orders.map((order) => (
            <article key={order.id} className="card">
              {summary(order)}
              {statusSelect(order)}
              <button type="button" className="btn-outline mt-3 w-full" onClick={() => viewOrder(order)}>
                View details
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
