import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata("Page not found", "That page does not exist.");

export default function NotFound() {
  return (
    <main className="wrap section max-w-xl text-center">
      <h1 className="page-title">Page not found</h1>
      <p className="lead mx-auto">That page does not exist.</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/" className="btn-primary">
          Back to the shop
        </Link>
        <Link href="/track" className="btn-outline">
          Track my order
        </Link>
      </div>
    </main>
  );
}
