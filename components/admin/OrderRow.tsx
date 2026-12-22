import type { Dashboard } from "@/lib/dashboard";
import { indiaTime, rupees } from "@/lib/format";
import { statusLabel } from "@/lib/orderStatus";

/** One order in a dashboard list. */
export default function OrderRow({ order, note }: { order: Dashboard["toShip"]["orders"][number]; note?: string | null }) {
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
