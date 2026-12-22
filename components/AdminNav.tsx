"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin/dashboard", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/bookings", "Tours"],
  ["/admin/enquiries", "Wholesale"],
];

export default function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <nav aria-label="Admin" className="bg-pine-950 text-white print:hidden">
      {/* Tighter on phones so all five fit on one line; wraps if the text is larger. */}
      <ul className="wrap flex flex-wrap justify-between px-2 sm:justify-start sm:gap-1 sm:px-6">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined}
              className="flex min-h-12 items-center rounded-lg px-1.5 text-[13px] font-semibold aria-[current]:bg-white/15 sm:px-3 sm:text-sm"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
