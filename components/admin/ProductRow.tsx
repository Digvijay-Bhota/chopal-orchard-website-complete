"use client";

import { useState } from "react";
import { sizedImage } from "@/lib/image";
import type { Product } from "./ProductForm";
import { sendJson } from "./sendJson";
import StockAdjust from "./StockAdjust";

function Thumbnail({ url }: { url?: string }) {
  const [failed, setFailed] = useState("");
  const box = "h-16 w-16 shrink-0 rounded-xl bg-mist-100";
  if (!url?.startsWith("https://") || failed === url) {
    return <span className={`${box} flex items-center justify-center text-center text-xs text-mist-600`}>No photo</span>;
  }
  return (
    <img
      src={sizedImage(url, 200)}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(url)}
      className={`${box} object-cover`}
    />
  );
}

/** One product in the admin list, with its quick actions. */
export default function ProductRow({
  product,
  onEdit,
  onChanged,
  onDeleted,
}: {
  product: Product;
  onEdit: () => void;
  /** Reloads the list and shows the message. */
  onChanged: (message: string) => Promise<void>;
  onDeleted: (message: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState("");
  const [refusal, setRefusal] = useState("");
  const [warning, setWarning] = useState("");
  const { id, name, isAvailable } = product;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const setAvailable = (on: boolean) =>
    run(async () => {
      const { ok, data } = await sendJson("/api/products", "PUT", { id, isAvailable: on });
      if (!ok) return setError(data.error || "Failed to update the product.");
      setRefusal("");
      await onChanged(`"${name}" is now ${on ? "on" : "off"}.`);
    });

  function remove() {
    if (!window.confirm(`Are you sure you want to delete "${name}"? This action cannot be undone.`)) return;
    setRefusal("");
    run(async () => {
      const { ok, status, data } = await sendJson("/api/products", "DELETE", { id });
      if (ok) await onDeleted(`"${name}" was deleted.`);
      else if (status === 404) await onDeleted(`"${name}" was already deleted.`);
      else if (status === 409) setRefusal(data.error);
      else setError(data.error || "Failed to delete the product.");
    });
  }

  return (
    <article className="card">
      <div className="flex items-start gap-3">
        <Thumbnail url={product.images[0]} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg">{name}</h2>
          <p className="text-sm text-mist-700">
            ₹{product.pricePerKg} per kg · {product.stockKg} kg in stock
          </p>
          <span className={`badge mt-1 ${isAvailable ? "bg-pine-100 text-pine-900" : ""}`}>
            {isAvailable ? "Available" : "Unavailable"}
          </span>
        </div>
      </div>

      {warning && (
        <p role="status" className="notice-warn mt-3">
          {warning}
        </p>
      )}
      {error && (
        <p role="alert" className="notice-error mt-3">
          {error}
        </p>
      )}
      {refusal && (
        <div role="alert" className="notice-warn mt-3">
          <p>
            {refusal} {isAvailable ? "Turn it off to stop new orders." : "It is already off, so it takes no new orders."}
          </p>
          {isAvailable && (
            <button type="button" className="btn-outline mt-3" disabled={busy} onClick={() => setAvailable(false)}>
              Turn off instead
            </button>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3 sm:flex">
        <button
          type="button"
          className="btn-outline"
          aria-label={`Turn ${isAvailable ? "off" : "on"} ${name}`}
          disabled={busy}
          onClick={() => setAvailable(!isAvailable)}
        >
          {isAvailable ? "Turn off" : "Turn on"}
        </button>
        <button type="button" className="btn-outline" aria-expanded={adjusting} onClick={() => setAdjusting(!adjusting)}>
          Adjust stock
        </button>
        <button type="button" className="btn-outline" onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="btn-danger" disabled={busy} onClick={remove}>
          Delete
        </button>
      </div>

      {adjusting && (
        <StockAdjust
          id={id}
          stockKg={product.stockKg}
          onClose={() => setAdjusting(false)}
          onFailed={() => onChanged("")}
          onSaved={async ({ stockKg, heldKg }) => {
            setWarning(
              heldKg > stockKg
                ? `Unpaid orders are holding ${heldKg} kg, but only ${stockKg} kg is in stock. If they are paid, some may need a refund.`
                : ""
            );
            await onChanged(`Stock of "${name}" is now ${stockKg} kg.`);
          }}
        />
      )}
    </article>
  );
}
