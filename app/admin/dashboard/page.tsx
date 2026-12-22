"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import RevenueChart from "@/components/admin/RevenueChart";
import type { Dashboard } from "@/lib/dashboard";
import { indiaTime, rupees } from "@/lib/format";
import { statusLabel } from "@/lib/orderStatus";

type Row = Dashboard["toShip"]["orders"][number];

function OrderRow({ order, note }: { order: Row; note?: string | null }) {
  return (
    <li className="py-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="min-w-0 break-words font-semibold">{order.name}</span>
        <span className="shrink-0 font-semibold">{rupees(order.total)}</span>
      </div>
      <p className="text-mist-600">
        {statusLabel(order.status)} · {indiaTime(order.createdAt)}
      </p>
      <p className="break-all font-mono text-xs text-mist-600">{order.orderNumber}</p>
      {note && <p className="mt-1 break-words text-ruby-700">{note}</p>}
    </li>
  );
}

function AttentionList({ title, count, href, children }: { title: string; count: number; href: string; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="flex items-center gap-2 text-base">
        {title} <span className="badge">{count}</span>
      </h3>
      <ul className="divide-y divide-mist-200">{children}</ul>
      {count > 5 && <p className="text-sm text-mist-600">Showing the 5 oldest of {count}.</p>}
      <Link href={href} className="link inline-flex min-h-10 items-center text-sm">
        See all: {title.toLowerCase()}
      </Link>
    </div>
  );
}

function CountLink({ label, count, href }: { label: string; count: number; href: string }) {
  if (count === 0) return null;
  return (
    <Link href={href} className="btn-outline mt-3 flex w-full justify-between rounded-xl px-4 text-left">
      {label} <span className="badge">{count}</span>
    </Link>
  );
}

function Content({ data }: { data: Dashboard }) {
  const { revenue, days, statuses, toShip, refunds, newEnquiries, upcomingTours, lowStock, lowStockKg, recent } = data;
  const counted = statuses.filter((item) => item.count > 0);
  const tiles = [
    ["Today", revenue.today],
    ["Last 7 days", revenue.week],
    ["Last 30 days", revenue.month],
  ] as const;

  return (
    <div className="mt-4 space-y-4">
      <section className="card" aria-labelledby="attention">
        <h2 id="attention" className="text-lg">Needs attention</h2>
        {toShip.count + refunds.count + newEnquiries === 0 ? (
          <p className="notice-success mt-3">Nothing needs attention.</p>
        ) : (
          <>
            <AttentionList title="Refund required" count={refunds.count} href="/admin/orders?status=refund">
              {refunds.orders.map((order) => (
                <OrderRow key={order.id} order={order} note={order.reason} />
              ))}
            </AttentionList>
            <AttentionList title="Paid, not shipped" count={toShip.count} href="/admin/orders?status=to-ship">
              {toShip.orders.map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
            </AttentionList>
          </>
        )}
        <CountLink label="New wholesale enquiries" count={newEnquiries} href="/admin/enquiries?status=NEW" />
        <CountLink label="Upcoming booked tours" count={upcomingTours} href="/admin/bookings?status=CONFIRMED&when=upcoming" />
        <Link href="/admin/orders" className="btn-outline mt-3 w-full sm:w-auto">
          Go to orders
        </Link>
      </section>

      <section aria-labelledby="revenue">
        <h2 id="revenue" className="text-lg">Paid revenue</h2>
        <dl className="mt-2 grid gap-2 sm:grid-cols-3">
          {tiles.map(([label, period]) => (
            <div key={label} className="card flex items-center justify-between gap-3 sm:block">
              <dt className="text-sm text-mist-600">{label}</dt>
              <dd className="text-right sm:text-left">
                <span className="block text-2xl font-bold">{rupees(period.revenue)}</span>
                <span className="text-sm text-mist-600">
                  {period.orders} {period.orders === 1 ? "order" : "orders"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-mist-600">By order date. Cancelled and refunded orders are not counted.</p>
      </section>

      <section className="card" aria-labelledby="chart">
        <h2 id="chart" className="text-lg">Last 30 days</h2>
        <RevenueChart days={days} />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="card" aria-labelledby="statuses">
          <h2 id="statuses" className="text-lg">Orders by status</h2>
          {counted.length === 0 ? (
            <p className="notice mt-3">No orders yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-mist-200 text-sm">
              {counted.map((item) => (
                <li key={item.status} className="flex justify-between gap-3 py-2">
                  <span>{statusLabel(item.status)}</span>
                  <span className="font-semibold">{item.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="stock">
          <h2 id="stock" className="text-lg">Low stock</h2>
          {lowStock.length === 0 ? (
            <p className="notice mt-3">No available product is below {lowStockKg} kg.</p>
          ) : (
            <>
              <p className="text-sm text-mist-600">Available products below {lowStockKg} kg.</p>
              <ul className="mt-2 divide-y divide-mist-200 text-sm">
                {lowStock.map((product) => (
                  <li key={product.id} className="flex justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">{product.name}</span>
                    <span className="shrink-0 font-semibold">{product.stockKg} kg</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Link href="/admin/products" className="btn-outline mt-3 w-full">
            Manage products
          </Link>
        </section>
      </div>

      <section className="card" aria-labelledby="recent">
        <h2 id="recent" className="text-lg">Recent orders</h2>
        {recent.length === 0 ? (
          <p className="notice mt-3">No orders yet.</p>
        ) : (
          <ul className="divide-y divide-mist-200">
            {recent.map((order) => (
              <OrderRow key={order.id} order={order} note={order.paymentStatus === "COMPLETED" ? null : "Not paid"} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [failed, setFailed] = useState(false);

  async function load() {
    setFailed(false);
    try {
      const response = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load the dashboard");
      setData(await response.json());
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Dashboard</h1>
      {failed ? (
        <div className="mt-4">
          <p role="alert" className="notice-error">Failed to load the dashboard.</p>
          <button type="button" className="btn-outline mt-3" onClick={load}>
            Try again
          </button>
        </div>
      ) : data ? (
        <Content data={data} />
      ) : (
        <div role="status" className="mt-4 space-y-3">
          <span className="sr-only">Loading dashboard…</span>
          <div className="skeleton h-40" />
          <div className="skeleton h-24" />
          <div className="skeleton h-40" />
        </div>
      )}
    </main>
  );
}
