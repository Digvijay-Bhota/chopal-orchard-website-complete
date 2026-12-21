import type { ReactNode } from "react";

/** Layout for policy pages the owner has not yet approved. */
export default function DraftPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 space-y-4 text-mist-800 leading-relaxed">
      <p className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 font-bold text-amber-900">
        DRAFT: not final. Details in [square brackets] are still to be confirmed.
      </p>
      <h1 className="font-serif text-3xl font-bold text-mist-900">{title}</h1>
      {children}
      <p>
        <a className="underline" href="/">
          Back to the shop
        </a>
      </p>
    </main>
  );
}
