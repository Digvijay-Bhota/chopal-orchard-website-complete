"use client";

/** Batch lookup, backed by `/api/traceability`. */

import { FormEvent, useState } from "react";
import Photo from "@/components/Photo";
import { calendarDate } from "@/lib/format";
import { sizedImage } from "@/lib/image";

interface Batch {
  batchCode: string;
  productName: string;
  productVariety: string;
  harvestDate: string;
  treeBlock: string;
  farmerNotes?: string | null;
  images: string[];
  isVerified: boolean;
}

export default function TraceabilityLookup() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [error, setError] = useState("");

  async function search(event: FormEvent) {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    setBatch(null);
    if (!clean) return setError("Enter the batch code from your box.");

    setLoading(true);
    setError("");
    // Only reads, so a stuck request can safely be dropped and tried again.
    const abort = new AbortController();
    const giveUp = window.setTimeout(() => abort.abort(), 20_000);
    try {
      const response = await fetch(`/api/traceability?batchCode=${encodeURIComponent(clean)}`, { signal: abort.signal });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.batchCode) setBatch(data);
      else setError(data?.error || "Could not check that code. Please try again.");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      window.clearTimeout(giveUp);
      setLoading(false);
    }
  }

  return (
    <div id="traceability" className="card">
      <h3 className="text-xl">Trace your box</h3>
      <form onSubmit={search} noValidate className="mt-3">
        <label htmlFor="batch-code" className="label">
          Batch code
        </label>
        {/* Wraps when the text is very large, so the button stays on the screen. */}
        <div className="flex flex-wrap gap-2">
          <input
            id="batch-code"
            className="input min-w-0 flex-1 basis-24"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "batch-code-error" : undefined}
          />
          <button type="submit" className="btn-outline shrink-0" disabled={loading}>
            {loading ? "Checking…" : "Check"}
          </button>
        </div>
      </form>

      {error && (
        <p id="batch-code-error" role="alert" className="notice-error mt-3">
          {error}
        </p>
      )}

      {/* Stays on the page, so a new result is read out. */}
      <div aria-live="polite">
        {batch && (
          <div className="mt-4 break-words">
            <p className="badge bg-pine-100 text-pine-900">
              {batch.isVerified ? "Verified harvest batch" : "Harvest batch record"}
            </p>
            <h4 className="mt-2 font-serif text-lg font-bold">
              {batch.productName} ({batch.batchCode})
            </h4>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-mist-600">Variety</dt>
              <dd>{batch.productVariety}</dd>
              <dt className="text-mist-600">Harvest date</dt>
              <dd>
                {batch.harvestDate ? calendarDate(batch.harvestDate) : "Not recorded"}
              </dd>
              <dt className="text-mist-600">Tree block</dt>
              <dd>{batch.treeBlock}</dd>
            </dl>
            {batch.farmerNotes && <p className="notice mt-3">{batch.farmerNotes}</p>}
            {batch.images?.[0] && (
              <Photo
                src={sizedImage(batch.images[0], 800)}
                alt={`Photo of batch ${batch.batchCode}`}
                loading="lazy"
                decoding="async"
                className="mt-3 aspect-video w-full rounded-xl object-cover"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
