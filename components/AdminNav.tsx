"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { signOut } from "next-auth/react";
import { rememberAdmin } from "@/lib/adminHint";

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
  const signedIn = pathname !== "/admin/login";

  // proxy.ts lets only an admin past the sign-in page.
  useEffect(() => {
    if (signedIn) rememberAdmin(true);
  }, [signedIn]);

  if (!signedIn) return null;

  // A full page load, so nothing from the signed-in session is left on screen.
  const logOut = () =>
    signOut({ redirect: false }).then(() => {
      rememberAdmin(false);
      window.location.assign("/");
    });

  return (
    <div className="bg-pine-950 text-white print:hidden">
      <div className="wrap flex justify-between gap-4 border-b border-white/15 text-sm font-semibold">
        <Link href="/" className="flex min-h-12 items-center">
          View site
        </Link>
        <button type="button" onClick={logOut} className="min-h-12">
          Log out
        </button>
      </div>
      <nav aria-label="Admin">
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
    </div>
  );
}
