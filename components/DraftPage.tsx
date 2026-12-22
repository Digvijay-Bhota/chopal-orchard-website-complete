import Link from "next/link";
import type { ReactNode } from "react";

/** Layout for policy pages the owner has not yet approved. */
export default function DraftPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="wrap section max-w-2xl space-y-4 leading-relaxed text-mist-800">
      <p className="notice-warn font-bold">
        DRAFT: not final. Details in [square brackets] are still to be confirmed.
      </p>
      <h1 className="page-title">{title}</h1>
      {children}
      <p>
        <Link className="link inline-flex min-h-12 items-center" href="/">
          Back to the shop
        </Link>
      </p>
    </main>
  );
}
