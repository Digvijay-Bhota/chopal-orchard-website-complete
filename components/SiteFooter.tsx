"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ORCHARD_ADDRESS, SOCIAL_LINKS, whatsappLink } from "@/lib/site";

const POLICIES = ["Contact", "Shipping", "Refund", "Privacy", "Terms"];

const item = "inline-flex min-h-11 min-w-11 items-center text-mist-200 hover:text-white hover:underline";

/** `business` holds the owner's details that are set, ready to read. */
export default function SiteFooter({ business = [] }: { business?: string[] }) {
  if (usePathname()?.startsWith("/admin")) return null;

  return (
    <footer className="bg-pine-950 py-12 text-sm text-mist-300">
      <div className="wrap grid gap-8 sm:grid-cols-3">
        <div>
          <p className="font-serif text-lg font-bold text-white">Chopal Orchard</p>
          <p className="mt-2">{ORCHARD_ADDRESS}</p>
          <a
            href={whatsappLink("Hi! I have a question about your apples.")}
            target="_blank"
            rel="noopener noreferrer"
            className="btn mt-4 bg-white text-pine-900 hover:bg-pine-100"
          >
            <MessageCircle className="h-4 w-4" aria-hidden /> Chat on WhatsApp
          </a>
        </div>

        <nav aria-label="Contact and orders">
          <h2 className="mb-2 font-sans text-xs uppercase tracking-widest text-mist-400">Contact</h2>
          <ul>
            <li>
              <Link href="/track" className={item}>
                Track my order
              </Link>
            </li>
            {SOCIAL_LINKS.map((social) => (
              <li key={social.name}>
                <a href={social.url} target="_blank" rel="noopener noreferrer" className={item}>
                  {social.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Policies">
          <h2 className="mb-2 font-sans text-xs uppercase tracking-widest text-mist-400">Policies</h2>
          <ul>
            {POLICIES.map((page) => (
              <li key={page}>
                <Link href={`/${page.toLowerCase()}`} className={item}>
                  {page}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {business.length > 0 && (
        <ul className="wrap mt-8 space-y-1 [overflow-wrap:anywhere]">
          {business.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </footer>
  );
}
