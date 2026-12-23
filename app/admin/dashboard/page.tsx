"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import DashboardSkeleton from "@/components/admin/DashboardSkeleton";
import LowStock from "@/components/admin/LowStock";
import NeedsAttention from "@/components/admin/NeedsAttention";
import OrderRow from "@/components/admin/OrderRow";
import SalesOverview from "@/components/admin/SalesOverview";
import type { Dashboard } from "@/lib/dashboard";
import { indiaClock } from "@/lib/format";
import { statusLabel } from "@/lib/orderStatus";

/** A shop without a single order: one message says more than a page of empty boxes. */
function NewShop({ data }: { data: Dashboard }) {
  return (
    <div className="mt-4 space-y-4">
      {data.newEnquiries + data.upcomingTours + data.newStays + data.failedEmails > 0 && <NeedsAttention data={data} />}
      <section className="card" aria-labelledby="no-orders">
        <h2 id="no-orders" className="text-lg">No orders yet</h2>
        <p className="mt-2 text-sm text-mist-700">
          Orders, revenue and top products appear here after the first order. Until then, check that your products are
          available and in stock.
        </p>
        {/* The low stock list below has its own link there. */}
        {data.lowStock.length === 0 && (
          <Link href="/admin/products" className="btn-primary mt-4 w-full sm:w-auto">
            Manage products
          </Link>
        )}
      </section>
      {data.lowStock.length > 0 && <LowStock products={data.lowStock} limitKg={data.lowStockKg} />}
    </div>
  );
}

function Content({ data }: { data: Dashboard }) {
  const { revenue, days, topProducts, statuses, lowStock, lowStockKg, recent } = data;
  const counted = statuses.filter((item) => item.count > 0);
  if (counted.length === 0) return <NewShop data={data} />;

  return (
    <div className="mt-4 space-y-4">
      <NeedsAttention data={data} />
      <SalesOverview revenue={revenue} days={days} topProducts={topProducts} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="card" aria-labelledby="statuses">
          <h2 id="statuses" className="text-lg">Orders by status</h2>
          <ul className="mt-2 divide-y divide-mist-200 text-sm">
            {counted.map((item) => (
              <li key={item.status} className="flex justify-between gap-3 py-2">
                <span>{statusLabel(item.status)}</span>
                <span className="font-semibold">{item.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <LowStock products={lowStock} limitKg={lowStockKg} />
      </div>

      <section className="card" aria-labelledby="recent">
        <h2 id="recent" className="text-lg">Recent orders</h2>
        <ul className="divide-y divide-mist-200">
          {recent.map((order) => (
            <OrderRow key={order.id} order={order} note={order.paymentStatus === "COMPLETED" ? null : "Not paid"} />
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Numbers already on screen stay there while this runs, and if it fails.
  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load the dashboard");
      setData(await response.json());
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="wrap max-w-3xl py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Dashboard</h1>
        {data && (
          <div className="flex items-center gap-3">
            <p className="text-sm text-mist-600" aria-live="polite">
              Updated {indiaClock(data.updatedAt)}
            </p>
            {/* aria-disabled rather than disabled, so the button keeps the focus while it loads. */}
            <button
              type="button"
              className="btn-outline aria-disabled:cursor-wait aria-disabled:opacity-60"
              aria-disabled={loading}
              onClick={() => !loading && load()}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        )}
      </div>

      {data && failed && (
        <p role="alert" className="notice-error mt-3">
          Could not refresh. These are still the numbers from {indiaClock(data.updatedAt)}.
        </p>
      )}

      {data ? (
        <Content data={data} />
      ) : failed ? (
        <div className="mt-4">
          <p role="alert" className="notice-error">Failed to load the dashboard. Check your connection and try again.</p>
          <button type="button" className="btn-outline mt-3" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <DashboardSkeleton />
      )}
    </main>
  );
}
