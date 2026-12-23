import Link from "next/link";
import type { ReactNode } from "react";
import { whatsappLink } from "@/lib/site";

/** Shared layout for the contact and policy pages. */
export default function PolicyPage({
  title,
  updated = "22 December 2026",
  children,
}: {
  title: string;
  /** When this page's text last changed. Give it on a page you edit. */
  updated?: string;
  children: ReactNode;
}) {
  return (
    <main className="wrap section max-w-2xl space-y-4 leading-relaxed text-mist-800">
      <h1 className="page-title">{title}</h1>
      <p className="text-sm text-mist-600">Last updated: {updated}</p>
      {children}
      <p>
        Questions?{" "}
        <a className="link" href={whatsappLink("Hi! I have a question.")}>
          Message us on WhatsApp
        </a>
        .
      </p>
      <p>
        <Link className="link inline-flex min-h-12 items-center" href="/">
          Back to the shop
        </Link>
      </p>
    </main>
  );
}

export function PolicySection({ heading, items }: { heading: string; items: ReactNode[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl">{heading}</h2>
      <ul className="list-disc space-y-1 pl-6">
        {items.map((entry, index) => (
          <li key={index}>{entry}</li>
        ))}
      </ul>
    </section>
  );
}
