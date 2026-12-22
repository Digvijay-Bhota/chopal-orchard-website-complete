import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [orders, products, b2bInquiries] = await Promise.all([
    prisma.order.count(),
    prisma.product.count(),
    prisma.b2BInquiry.count(),
  ]);

  const cards = [
    { label: "Orders", count: orders, href: "/admin/orders" },
    { label: "Products", count: products, href: "/admin/products" },
    { label: "Wholesale enquiries", count: b2bInquiries },
  ];

  return (
    <main className="wrap py-8">
      <h1 className="page-title">Dashboard</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="card">
            <p className="text-sm text-mist-600">{card.label}</p>
            <p className="text-3xl font-bold">{card.count}</p>
            {card.href && (
              <Link href={card.href} className="link mt-2 inline-block">
                Manage
              </Link>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
