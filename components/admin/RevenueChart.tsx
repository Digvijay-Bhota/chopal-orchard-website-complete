"use client";

import { KeyboardEvent, PointerEvent, useState } from "react";
import { axisMax, dailyBars, weeklyBars, type Bar, type Day } from "@/lib/dashboardChart";
import { dayLabel, rupees, shortRupees } from "@/lib/format";

const orderWord = (count: number) => `${count} ${count === 1 ? "order" : "orders"}`;
const describe = (bar: Bar) => `${bar.label}: ${rupees(bar.revenue)}, ${orderWord(bar.orders)}`;

/** Bars with a y-axis. Tap, drag or use the arrow keys to read one. */
function Plot({ bars, unit, dates }: { bars: Bar[]; unit: string; dates: string[] }) {
  const last = bars.length - 1;
  const [selected, setSelected] = useState(last);
  const top = axisMax(Math.max(...bars.map((bar) => bar.revenue)));
  const select = (index: number) => setSelected(Math.min(last, Math.max(0, index)));

  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    select(Math.floor(((event.clientX - box.left) / box.width) * bars.length));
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
        {describe(bars[selected])}
      </p>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        {/* The negative margin centres the first and last labels on their gridlines. */}
        <div className="-my-2 flex flex-col justify-between text-right text-xs leading-4 tabular-nums text-mist-600" aria-hidden="true">
          {[top, top / 2, 0].map((value) => (
            <span key={value}>{shortRupees(value)}</span>
          ))}
        </div>
        <div className="relative">
          <div className="absolute inset-x-0 top-0 border-t border-mist-200" />
          <div className="absolute inset-x-0 top-1/2 border-t border-mist-200" />
          <div
            role="slider"
            tabIndex={0}
            aria-label={`Paid revenue by ${unit}`}
            aria-valuemin={1}
            aria-valuemax={bars.length}
            aria-valuenow={selected + 1}
            aria-valuetext={describe(bars[selected])}
            className="relative flex h-40 cursor-pointer touch-pan-y gap-0.5 border-b border-mist-300"
            onPointerDown={point}
            onPointerMove={point}
            onKeyDown={press}
          >
            {bars.map((bar, index) => (
              <div key={bar.key} className={`flex min-w-0 flex-1 items-end justify-center ${index === selected ? "bg-mist-200/70" : ""}`}>
                {bar.revenue > 0 ? (
                  <div
                    className={`min-h-1 w-full max-w-6 rounded-t ${index === selected ? "bg-ruby-900" : "bg-ruby-700"}`}
                    style={{ height: `${(bar.revenue / top) * 100}%` }}
                  />
                ) : (
                  // A stub, so a day without sales reads as zero and not as missing.
                  <div className="h-0.5 w-full max-w-6 bg-mist-400" />
                )}
              </div>
            ))}
          </div>
        </div>
        <p className="col-start-2 mt-2 flex justify-between gap-2 text-xs text-mist-600" aria-hidden="true">
          {dates.map((date) => (
            <span key={date}>{dayLabel(date)}</span>
          ))}
        </p>
      </div>
    </>
  );
}

/** One bar a day, or one a week beyond 30 days, with the same figures as a table. */
export default function RevenueChart({ days }: { days: Day[] }) {
  const weekly = days.length > 30;
  const unit = weekly ? "week" : "day";
  const bars = weekly ? weeklyBars(days) : dailyBars(days);
  const dates = [0, (days.length - 1) >> 1, days.length - 1].map((index) => days[index].date);

  return (
    <>
      <p className="text-sm text-mist-600">
        {weekly ? "One bar a week, ending today. The first week is shorter." : "One bar a day, ending today."}
      </p>
      {/* A new period starts again at its latest bar. */}
      <Plot key={days.length} bars={bars} unit={unit} dates={dates} />
      <details className="mt-2 text-sm">
        <summary className="link flex min-h-12 cursor-pointer items-center">Show as a table</summary>
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">Paid revenue and orders by {unit}</caption>
          <thead>
            <tr className="border-b border-mist-200">
              <th scope="col" className="py-1">{weekly ? "Week" : "Date"}</th>
              <th scope="col" className="py-1 pl-2 text-right">Orders</th>
              <th scope="col" className="py-1 pl-2 text-right">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.key} className="border-b border-mist-100">
                <th scope="row" className="py-1 font-normal">{bar.label}</th>
                <td className="py-1 pl-2 text-right">{bar.orders}</td>
                <td className="whitespace-nowrap py-1 pl-2 text-right">{rupees(bar.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
