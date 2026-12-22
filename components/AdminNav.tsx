"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin/dashboard", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
];

export default function AdminNav() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <nav aria-label="Admin" className="bg-pine-950 text-white print:hidden">
      <ul className="wrap flex gap-1">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="flex min-h-12 items-center rounded-lg px-3 text-sm font-semibold aria-[current=page]:bg-white/15"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
