"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin/dashboard", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/batches", "Batches"],
  ["/admin/bookings", "Tours"],
  ["/admin/enquiries", "Wholesale"],
];

export default function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <nav aria-label="Admin" className="bg-pine-950 text-white print:hidden">
      {/* Two rows of three on phones, one row from sm up. */}
      <ul className="wrap grid grid-cols-3 px-2 sm:flex sm:gap-1 sm:px-6">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined}
              className="flex min-h-12 items-center justify-center rounded-lg px-1.5 text-sm font-semibold aria-[current]:bg-white/15 sm:px-3"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
