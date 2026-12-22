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
  ["/admin/reviews", "Reviews"],
  ["/admin/emails", "Emails"],
];

export default function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <nav aria-label="Admin" className="bg-pine-950 text-white print:hidden">
      {/* Two rows of four on phones, one row from sm up. */}
      <ul className="wrap grid grid-cols-4 px-2 sm:flex sm:gap-1 sm:px-6">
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
