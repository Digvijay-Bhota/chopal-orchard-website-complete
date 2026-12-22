"use client";

/** Batch lookup, backed by `/api/traceability`. */

import { FormEvent, useState } from "react";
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
    try {
      const response = await fetch(`/api/traceability?batchCode=${encodeURIComponent(clean)}`);
      const data = await response.json();
      if (response.ok) setBatch(data);
      else setError(data.error || "No batch found with that code.");
    } catch {
      setError("Could not check that code. Please try again.");
    } finally {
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
        <div className="flex gap-2">
          <input
            id="batch-code"
            className="input min-w-0 flex-1"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" className="btn-outline shrink-0" disabled={loading}>
            {loading ? "Checking…" : "Check"}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="notice-error mt-3">
          {error}
        </p>
      )}

      {batch && (
        <div className="mt-4" aria-live="polite">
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
              {batch.harvestDate
                ? new Date(batch.harvestDate).toLocaleDateString("en-IN", { dateStyle: "medium" })
                : "Not recorded"}
            </dd>
            <dt className="text-mist-600">Tree block</dt>
            <dd>{batch.treeBlock}</dd>
          </dl>
          {batch.farmerNotes && <p className="notice mt-3">{batch.farmerNotes}</p>}
          {batch.images?.[0] && (
            <img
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
  );
}
