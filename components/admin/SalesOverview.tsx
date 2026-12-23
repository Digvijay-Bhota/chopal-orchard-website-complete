"use client";

import { useState } from "react";
import RevenueChart from "@/components/admin/RevenueChart";
import TopProducts from "@/components/admin/TopProducts";
import type { Dashboard } from "@/lib/dashboard";
import { PERIODS, type Period } from "@/lib/dashboardChart";
import { rupees } from "@/lib/format";

function Tile({ label, revenue, orders }: { label: string; revenue: number; orders: number }) {
  const amount = rupees(revenue);
  return (
    <div className="card p-3 md:p-4">
      <dt className="text-sm text-mist-600">{label}</dt>
      <dd className="[container-type:inline-size]">
        {/* Long amounts shrink to the width of the tile instead of spilling out. */}
        <span className="block whitespace-nowrap font-bold" style={{ fontSize: `min(1.5rem, ${(170 / amount.length).toFixed(1)}cqw)` }}>
          {amount}
        </span>
        <span className="text-sm text-mist-600">
          {orders} {orders === 1 ? "order" : "orders"}
        </span>
      </dd>
    </div>
  );
}

/** Revenue tiles, then the chart and top products for the chosen period. */
export default function SalesOverview({ revenue, days, topProducts }: Pick<Dashboard, "revenue" | "days" | "topProducts">) {
  const [period, setPeriod] = useState<Period>(30);
  const longer = PERIODS.find((value) => value > period && revenue[value].orders > 0);

  function showLonger(value: Period) {
    setPeriod(value);
    // The button that was pressed goes away, so keep the focus nearby.
    document.getElementById(`period-${value}`)?.focus();
  }

  return (
    <>
      <section aria-labelledby="revenue">
        <h2 id="revenue" className="text-lg">Paid revenue</h2>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label="Today" {...revenue.today} />
          {PERIODS.map((value) => (
            <Tile key={value} label={`Last ${value} days`} {...revenue[value]} />
          ))}
        </dl>
        <p className="mt-2 text-sm text-mist-600">By order date. Cancelled and refunded orders are not counted, and part refunds are taken off.</p>
      </section>

      <div role="group" aria-label="Period for the chart and top products" className="grid grid-cols-3 gap-2 sm:w-80">
        {PERIODS.map((value) => (
          <button
            key={value}
            id={`period-${value}`}
            type="button"
            aria-pressed={period === value}
            className={`${period === value ? "btn-primary" : "btn-outline"} px-2`}
            onClick={() => setPeriod(value)}
          >
            {value} days
          </button>
        ))}
      </div>

      <section className="card" aria-labelledby="chart">
        <h2 id="chart" className="text-lg">Last {period} days</h2>
        {revenue[period].orders === 0 ? (
          <div className="notice mt-3">
            <p>No paid orders in the last {period} days.</p>
            {longer && (
              <button type="button" className="btn-outline mt-3" onClick={() => showLonger(longer)}>
                Show last {longer} days
              </button>
            )}
          </div>
        ) : (
          <RevenueChart days={days.slice(-period)} />
        )}
      </section>

      <TopProducts period={period} {...topProducts[period]} />
    </>
  );
}
