"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getSession } from "next-auth/react";
import { Menu, Mountain, ShieldCheck, X } from "lucide-react";
import { adminUsedHere } from "@/lib/adminHint";
import { NAV_LINKS } from "@/lib/site";

export default function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const [admin, setAdmin] = useState(false);
  const inAdminArea = pathname?.startsWith("/admin") ?? false;

  // Asked again on leaving the admin area, which is where signing in happens. The link this shows
  // is only a shortcut: proxy.ts and each admin API check the account themselves.
  useEffect(() => {
    if (inAdminArea) return;
    if (!adminUsedHere()) return setAdmin(false);
    let stale = false;
    getSession()
      .then((session) => !stale && setAdmin(session?.user?.role === "ADMIN"))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [inAdminArea]);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The admin area has its own navigation.
  if (inAdminArea) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-mist-200 bg-white/95 backdrop-blur">
      <div className="wrap flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex min-h-12 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-pine-800 text-white">
            <Mountain className="h-5 w-5" aria-hidden />
          </span>
          <span className="font-serif text-lg font-bold">Chopal Orchard</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-12 min-w-11 items-center justify-center text-sm font-semibold text-mist-700 hover:text-ruby-700"
            >
              {link.label}
            </Link>
          ))}
          {admin && (
            <Link
              href="/admin/dashboard"
              className="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-pine-800 px-4 text-sm font-semibold text-white hover:bg-pine-900"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden /> Admin
            </Link>
          )}
        </nav>

        <button
          ref={toggle}
          type="button"
          className="flex h-12 w-12 items-center justify-center rounded-full lg:hidden"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </div>

      {open && (
        <nav id="site-menu" aria-label="Main" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-mist-200 bg-white lg:hidden">
          <ul className="wrap py-2">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center text-base font-semibold text-mist-800"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            {admin && (
              <li className="border-t border-mist-200">
                <Link
                  href="/admin/dashboard"
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center gap-2 text-base font-semibold text-pine-800"
                >
                  <ShieldCheck className="h-5 w-5" aria-hidden /> Admin
                </Link>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
