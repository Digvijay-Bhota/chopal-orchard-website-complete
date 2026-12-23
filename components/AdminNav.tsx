"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin/dashboard", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/batches", "Batches"],
  ["/admin/bookings", "Tours"],
  ["/admin/stays", "Stays"],
  ["/admin/enquiries", "Wholesale"],
  ["/admin/reviews", "Reviews"],
  ["/admin/emails", "Emails"],
];

export default function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <nav aria-label="Admin" className="bg-pine-950 text-white print:hidden">
      {/* Three rows of three on phones, five columns on tablets, one row from lg up. */}
      <ul className="wrap grid grid-cols-3 px-2 sm:grid-cols-5 sm:px-6 lg:flex lg:gap-1">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined}
              className="flex min-h-12 items-center justify-center rounded-lg text-[13px] font-semibold aria-[current]:bg-white/15 sm:px-3 sm:text-sm"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
