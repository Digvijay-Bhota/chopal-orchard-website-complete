// Shared by the dashboard query and the page, so it must not import the database client.
import { dayLabel } from "./format";

/** The day ranges the dashboard can show. */
export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export type Day = { date: string; revenue: number; orders: number };
export type Bar = { key: string; label: string; revenue: number; orders: number };

export const dailyBars = (days: Day[]): Bar[] =>
  days.map((day) => ({ key: day.date, label: dayLabel(day.date), revenue: day.revenue, orders: day.orders }));

/** "16–22 Dec", or "30 Nov – 6 Dec" across two months. */
function rangeLabel(from: string, to: string) {
  if (from === to) return dayLabel(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}–${dayLabel(to)}`;
  return `${dayLabel(from)} – ${dayLabel(to)}`;
}

/** Seven-day groups counted back from the last day, so only the first can be shorter. */
export function weeklyBars(days: Day[]): Bar[] {
  const bars: Bar[] = [];
  for (let end = days.length; end > 0; end -= 7) {
    const week = days.slice(Math.max(0, end - 7), end);
    bars.unshift({
      key: week[0].date,
      label: rangeLabel(week[0].date, week[week.length - 1].date),
      revenue: week.reduce((paise, day) => paise + Math.round(day.revenue * 100), 0) / 100,
      orders: week.reduce((sum, day) => sum + day.orders, 0),
    });
  }
  return bars;
}

/** The first round number that is not below the largest bar, for the top of the chart. */
export function axisMax(largest: number) {
  if (largest <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(largest));
  // Halving any of these still gives a tidy middle gridline.
  const step = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((value) => value * unit >= largest)!;
  return Number((step * unit).toPrecision(2));
}
