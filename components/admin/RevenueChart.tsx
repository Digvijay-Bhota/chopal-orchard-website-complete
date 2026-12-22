"use client";

import { KeyboardEvent, PointerEvent, useState } from "react";
import { dayLabel, rupees } from "@/lib/format";

type Day = { date: string; revenue: number; orders: number };

const orderWord = (count: number) => `${count} ${count === 1 ? "order" : "orders"}`;
const describe = (day: Day) => `${dayLabel(day.date)}: ${rupees(day.revenue)}, ${orderWord(day.orders)}`;

/** One bar a day. Tap, drag or use the arrow keys to read a day. */
export default function RevenueChart({ days }: { days: Day[] }) {
  const last = days.length - 1;
  const [selected, setSelected] = useState(last);
  const max = Math.max(0, ...days.map((day) => day.revenue));
  if (max === 0) return <p className="notice mt-3">No paid orders in the last 30 days.</p>;

  const peak = days.findIndex((day) => day.revenue === max);
  // Shifting the label by the same share keeps it inside the chart at both ends.
  const peakAt = ((peak + 0.5) / days.length) * 100;
  const select = (index: number) => setSelected(Math.min(last, Math.max(0, index)));

  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    select(Math.floor(((event.clientX - box.left) / box.width) * days.length));
  }

  function press(event: KeyboardEvent<HTMLDivElement>) {
    const next = { ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1, ArrowUp: selected + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  }

  return (
    <>
      <p className="mt-3 text-sm font-semibold" aria-hidden="true">
        {describe(days[selected])}
      </p>
      <p className="relative mt-3 h-4 text-xs text-mist-600" aria-hidden="true">
        <span className="absolute whitespace-nowrap" style={{ left: `${peakAt}%`, transform: `translateX(-${peakAt}%)` }}>
          Highest {rupees(max)}
        </span>
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Paid revenue by day"
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={selected + 1}
        aria-valuetext={describe(days[selected])}
        className="mt-1 flex h-32 cursor-pointer touch-pan-y gap-0.5 border-b border-mist-300"
        onPointerDown={point}
        onPointerMove={point}
        onKeyDown={press}
      >
        {days.map((day, index) => (
          <div key={day.date} className={`flex flex-1 items-end justify-center ${index === selected ? "bg-mist-200" : ""}`}>
            {day.revenue > 0 && (
              <div
                className={`min-h-0.5 w-full max-w-6 rounded-t ${index === selected ? "bg-ruby-900" : "bg-ruby-700"}`}
                style={{ height: `${(day.revenue / max) * 100}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <p className="mt-1 flex justify-between text-xs text-mist-600" aria-hidden="true">
        <span>{dayLabel(days[0].date)}</span>
        <span>{dayLabel(days[last].date)}</span>
      </p>
      <details className="mt-2 text-sm">
        <summary className="link flex min-h-12 cursor-pointer items-center">Show as a table</summary>
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">Paid revenue and orders by day</caption>
          <thead>
            <tr className="border-b border-mist-200">
              <th scope="col" className="py-1">Date</th>
              <th scope="col" className="py-1 text-right">Orders</th>
              <th scope="col" className="py-1 text-right">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date} className="border-b border-mist-100">
                <th scope="row" className="py-1 font-normal">{dayLabel(day.date)}</th>
                <td className="py-1 text-right">{day.orders}</td>
                <td className="py-1 text-right">{rupees(day.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
