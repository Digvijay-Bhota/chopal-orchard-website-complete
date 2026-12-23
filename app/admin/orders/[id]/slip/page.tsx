"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";

type Slip = {
  orderNumber: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  refundRequired: boolean;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingPhone: string;
  items: { id: string; batchCode: string | null; quantityKg: string | number; product: { name: string } }[];
};

/** Reasons not to send this box, shown on screen only. */
function warnings(order: Slip) {
  const refunded = order.status === "REFUNDED" || order.paymentStatus === "REFUNDED";
  return [
    !refunded && order.paymentStatus !== "COMPLETED" && "This order has not been paid.",
    order.status === "CANCELLED" && "This order is cancelled.",
    refunded && "This order has been refunded.",
    order.refundRequired && "This order needs a refund.",
  ].filter(Boolean) as string[];
}

const Box = () => <span aria-hidden className="inline-block h-4 w-4 shrink-0 border border-black align-middle" />;

function SlipContent({ order }: { order: Slip }) {
  const problems = warnings(order);
  const totalKg = order.items.reduce((sum, item) => sum + Math.round(Number(item.quantityKg) * 100), 0) / 100;

  return (
    <>
      {problems.length > 0 && (
        <div role="alert" className="notice-warn mt-4 font-bold print:hidden">
          <p>Check before sending:</p>
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}

      <article className="card mt-4 text-black print:mt-0 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="border-b-2 border-black pb-3">
          <p className="font-serif text-2xl font-bold">Chopal Apple Orchard</p>
          <h1 className="mt-1 font-sans text-sm font-bold uppercase tracking-widest">Packing slip</h1>
        </header>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 print:grid-cols-2">
          <div>
            <dt className="font-bold">Order number</dt>
            <dd className="break-all font-mono">{order.orderNumber}</dd>
          </div>
          <div>
            <dt className="font-bold">Order date</dt>
            <dd>
              {new Date(order.createdAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "Asia/Kolkata",
              })}
            </dd>
          </div>
        </dl>

        <section className="mt-5 break-words" aria-labelledby="ship-to">
          <h2 id="ship-to" className="font-sans text-sm">
            Ship to
          </h2>
          <address className="mt-1 text-lg not-italic leading-snug">
            <strong>{order.shippingName}</strong>
            <br />
            {order.shippingAddress}
            <br />
            {order.shippingCity}, {order.shippingState} {order.shippingPincode}
            <br />
            Phone: {order.shippingPhone}
          </address>
        </section>

        <table className="mt-5 w-full table-fixed text-left text-sm">
          <thead className="border-b border-black">
            <tr>
              <th scope="col" className="w-7 py-2">
                <span className="sr-only">Packed</span>
              </th>
              <th scope="col" className="py-2 pl-2">
                Item
              </th>
              <th scope="col" className="w-1/3 py-2 pl-2 sm:w-1/4 print:w-1/4">
                Batch
              </th>
              <th scope="col" className="w-14 py-2 text-right">
                Kg
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-mist-300 align-top">
                <td className="py-2">
                  <Box />
                </td>
                <td className="break-words py-2 pl-2">{item.product.name}</td>
                <td className="break-words py-2 pl-2 font-mono text-xs">{item.batchCode || "—"}</td>
                <td className="py-2 text-right">{Number(item.quantityKg)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-black font-bold">
              <th scope="row" colSpan={3} className="py-2">
                Total kg
              </th>
              <td className="py-2 text-right">{totalKg}</td>
            </tr>
          </tfoot>
        </table>

        <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm">
          {["Weight checked", "Box sealed", "Label checked"].map((check) => (
            <li key={check} className="flex items-center gap-2">
              <Box /> {check}
            </li>
          ))}
        </ul>

        <p className="mt-6 border-t border-mist-300 pt-3 text-sm">Thank you for your order.</p>
      </article>
    </>
  );
}

export default function PackingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [order, setOrder] = useState<Slip | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 404 ? "Order not found." : "Failed to load the order.");
      setOrder(await response.json());
    } catch (error) {
      console.error(error);
      setError(error instanceof Error ? error.message : "Failed to load the order.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="wrap max-w-2xl py-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Link href="/admin/orders" className="btn-outline">
          Back to orders
        </Link>
        {order && (
          <button type="button" className="btn-primary" onClick={() => window.print()}>
            Print
          </button>
        )}
      </div>

      {/* A loaded slip has its own heading. */}
      {!order && <h1 className="sr-only">Packing slip</h1>}

      {error ? (
        <div className="mt-4">
          <p role="alert" className="notice-error">
            {error}
          </p>
          <button type="button" className="btn-outline mt-3" onClick={load}>
            Try again
          </button>
        </div>
      ) : order ? (
        <SlipContent order={order} />
      ) : (
        <div role="status" className="mt-4">
          <span className="sr-only">Loading packing slip…</span>
          <div className="skeleton h-96" />
        </div>
      )}
    </main>
  );
}
