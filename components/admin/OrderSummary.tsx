import { indiaDay, rupees } from "@/lib/format";
import { statusLabel } from "@/lib/orderStatus";
import StatusPicker from "./StatusPicker";

export type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  refundRequired?: boolean;
  refundReason?: string | null;
  refunds?: { id: string; reference: string; amount: string | number; extraPayment: boolean; createdAt: string }[];
  secondPaymentDue?: number;
  paymentId: string | null;
  paymentMethod: string | null;
  subtotal: string | number;
  shippingCost: string | number;
  tax: string | number;
  total: string | number;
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
  user?: { firstName?: string; lastName?: string; email?: string } | null;
  items: {
    id: string;
    batchCode: string | null;
    quantityKg: string | number;
    unitPrice: string | number;
    totalPrice: string | number;
    product: { name: string };
  }[];
};

const NEXT_STATUSES: Record<string, string[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
};

/** Only what the server will accept: paid orders move on, unpaid ones can only be cancelled. */
function availableStatuses({ status, paymentStatus }: Order) {
  const paid = paymentStatus === "COMPLETED";
  return (NEXT_STATUSES[status] ?? []).filter((next) => (next === "CANCELLED") !== paid);
}

function customerName(order: Order) {
  const fullName = `${order.user?.firstName ?? ""} ${order.user?.lastName ?? ""}`.trim();
  return order.guestName || fullName || order.user?.email || "Guest";
}

/** Rupees of a paid order's total not yet recorded as refunded. */
export function leftToRefund(order: Order) {
  if (order.paymentStatus !== "COMPLETED") return 0;
  const paise = (amount: string | number) => Math.round(Number(amount) * 100);
  const paidBack = (order.refunds ?? []).reduce((sum, refund) => sum + (refund.extraPayment ? 0 : paise(refund.amount)), 0);
  return Math.max(0, paise(order.total) - paidBack) / 100;
}

function Refunds({ order }: { order: Order }) {
  if (!order.refunds?.length) return null;
  return (
    <div className="mt-3 text-sm">
      <p className="font-semibold">Refunds recorded</p>
      <ul>
        {order.refunds.map((refund) => (
          <li key={refund.id} className="break-all">
            {indiaDay(refund.createdAt)}: {rupees(Number(refund.amount))}, reference {refund.reference}
            {refund.extraPayment && " (second payment)"}
          </li>
        ))}
      </ul>
      {order.paymentStatus === "COMPLETED" && <p>Left of this order&apos;s total: {rupees(leftToRefund(order))}</p>}
    </div>
  );
}

export function OrderSummary({ order }: { order: Order }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="badge">{statusLabel(order.status)}</span>
        <span className={`badge ${order.paymentStatus === "COMPLETED" ? "bg-pine-100 text-pine-900" : ""}`}>
          Payment: {order.paymentStatus}
        </span>
      </div>
      <h2 className="mt-3 break-words text-lg">{customerName(order)}</h2>
      <p className="text-2xl font-bold">{rupees(Number(order.total))}</p>
      <p className="break-all font-mono text-xs text-mist-600">{order.orderNumber}</p>
      <p className="text-sm text-mist-600">
        {new Date(order.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
      </p>
      {order.refundRequired && (
        <p className="notice-error mt-3 font-bold">
          REFUND REQUIRED: {order.refundReason}. Refund in the Razorpay dashboard, then record it in the order details.
        </p>
      )}
      <Refunds order={order} />
    </>
  );
}

export function StatusSelect({
  order,
  busy,
  onSelect,
}: {
  order: Order;
  busy: boolean;
  onSelect: (status: string) => void;
}) {
  const statuses = availableStatuses(order);
  if (statuses.length === 0) return null;
  return (
    <StatusPicker
      id={`status-${order.id}`}
      options={statuses.map((status) => [status, statusLabel(status)])}
      busy={busy}
      onSelect={onSelect}
    />
  );
}
