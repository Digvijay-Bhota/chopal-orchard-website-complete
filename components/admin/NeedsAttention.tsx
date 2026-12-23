import Link from "next/link";
import OrderRow from "@/components/admin/OrderRow";
import type { Dashboard } from "@/lib/dashboard";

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

/** What the admin has to act on, shown before any figures. */
export default function NeedsAttention({ data }: { data: Dashboard }) {
  const { toShip, refunds, newEnquiries, upcomingTours, newStays, failedEmails } = data;
  return (
    <section className="card" aria-labelledby="attention">
      <h2 id="attention" className="text-lg">Needs attention</h2>
      {toShip.count + refunds.count + newEnquiries + newStays + failedEmails === 0 ? (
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
      <CountLink label="Emails that failed or need checking" count={failedEmails} href="/admin/emails" />
      <CountLink label="New farm stay requests" count={newStays} href="/admin/stays?status=REQUESTED" />
      <CountLink label="New wholesale enquiries" count={newEnquiries} href="/admin/enquiries?status=NEW" />
      <CountLink label="Upcoming booked tours" count={upcomingTours} href="/admin/bookings?status=CONFIRMED&when=upcoming" />
      <Link href="/admin/orders" className="btn-outline mt-3 w-full sm:w-auto">
        Go to orders
      </Link>
    </section>
  );
}
