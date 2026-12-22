"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { ListSkeleton, LoadError, Pager } from "@/components/admin/ListStates";
import { sendJson } from "@/components/admin/sendJson";
import { Filters } from "@/components/admin/StatusList";
import useAdminList, { type ListPage } from "@/components/admin/useAdminList";
import Rating from "@/components/Rating";
import { indiaDay } from "@/lib/format";
import { productPath } from "@/lib/site";

type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  isVerified: boolean;
  isFeatured: boolean;
  createdAt: string;
  product: { name: string; slug: string } | null;
};

const SHOW = [{ name: "show", label: "Show", all: "All reviews", options: { off: "Not on the site", on: "On the site" } }];

function Reviews() {
  const list = useAdminList<ListPage & { items: Review[] }>("/admin/reviews", "/api/admin/reviews", "Failed to load reviews.");
  const { query, result } = list;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const show = new URLSearchParams(query).get("show");

  function clearMessages() {
    setMessage("");
    setError("");
  }

  /** `isFeatured` null deletes the review. */
  async function change(id: string, isFeatured: boolean | null) {
    clearMessages();
    setBusyId(id);
    try {
      const { ok, status, data } = await sendJson(
        `/api/admin/reviews/${id}`,
        isFeatured === null ? "DELETE" : "PATCH",
        isFeatured === null ? {} : { isFeatured }
      );
      if (!ok) {
        setError(data.error || "Failed to change the review.");
        if (status === 404) list.retry();
        return;
      }
      // It leaves the list when deleted, or when the filter no longer covers it.
      const gone = isFeatured === null || (show !== null && (show === "on") !== isFeatured);
      list.update((current) => ({
        ...current,
        total: current.total - (gone ? 1 : 0),
        items: gone
          ? current.items.filter((item) => item.id !== id)
          : current.items.map((item) => (item.id === id ? { ...item, isFeatured: isFeatured! } : item)),
      }));
      setMessage(isFeatured === null ? "Review deleted." : isFeatured ? "Review is on the site." : "Review is hidden.");
      // Loads again, so a review from the next page moves up.
      if (gone) list.retry();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  function remove({ id, product }: Review) {
    const name = product ? ` of "${product.name}"` : "";
    if (window.confirm(`Delete this review${name}? This cannot be undone, and the buyer can send a new one.`)) {
      change(id, null);
    }
  }

  return (
    <>
      <Filters
        query={query}
        filters={SHOW}
        onApply={(next) => {
          clearMessages();
          list.goTo(next);
        }}
      />
      <div className="sticky top-2 z-10" aria-live="polite">
        {message && <p className="notice-success mt-4">{message}</p>}
      </div>
      {error && (
        <p role="alert" className="notice-error sticky top-2 z-10 mt-4">
          {error}
        </p>
      )}
      {list.loading && <ListSkeleton label="Loading reviews…" />}
      {list.error && <LoadError message={list.error} onRetry={list.retry} />}

      {result && (
        <>
          {result.total === 0 ? (
            <p role="status" className="notice mt-4">
              {show ? "No reviews match." : "No reviews yet."}
            </p>
          ) : (
            <p role="status" className="mt-4 text-sm font-semibold text-mist-700">
              {result.total.toLocaleString("en-IN")} {result.total === 1 ? "review" : "reviews"}
            </p>
          )}

          <div className="mt-2 space-y-3">
            {result.items.map((review) => (
              <article key={review.id} className="card break-words">
                <span className={`badge ${review.isFeatured ? "bg-pine-100 text-pine-900" : ""}`}>
                  {review.isFeatured ? "On the site" : "Not on the site"}
                </span>
                <h2 id={`product-${review.id}`} className="mt-3 text-lg">
                  {review.product ? (
                    <Link href={productPath(review.product.slug)} className="link">
                      {review.product.name}
                    </Link>
                  ) : (
                    "No product"
                  )}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Rating value={review.rating} />
                  {review.isVerified && <span className="badge">Verified buyer</span>}
                </div>
                {review.title && <h3 className="mt-3">{review.title}</h3>}
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-mist-700">{review.body}</p>
                <p className="mt-2 text-sm text-mist-600">{indiaDay(review.createdAt)}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:flex">
                  <button
                    type="button"
                    className="btn-outline"
                    aria-describedby={`product-${review.id}`}
                    disabled={busyId === review.id}
                    onClick={() => change(review.id, !review.isFeatured)}
                  >
                    {review.isFeatured ? "Hide" : "Approve"}
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    aria-describedby={`product-${review.id}`}
                    disabled={busyId === review.id}
                    onClick={() => remove(review)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>

          <Pager
            result={result}
            onPage={(page) => {
              clearMessages();
              list.goToPage(page);
            }}
          />
        </>
      )}
    </>
  );
}

export default function AdminReviewsPage() {
  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Reviews</h1>
      <p className="mt-2 text-sm text-mist-700">
        A review shows on its product page only after you approve it. Hiding keeps it, and that buyer cannot send another
        for the same order. Deleting it lets them send a new one.
      </p>
      <Suspense fallback={<ListSkeleton label="Loading reviews…" />}>
        <Reviews />
      </Suspense>
    </main>
  );
}
