"use client";

import { FormEvent, useRef, useState } from "react";
import Field from "@/components/Field";
import { MAX_STOCK_CHANGE_KG } from "@/lib/stockLimits";
import { sendJson } from "./sendJson";

/** Adds to or removes from a product's stock. */
export default function StockAdjust({
  id,
  stockKg,
  onSaved,
  onFailed,
  onClose,
}: {
  id: string;
  stockKg: number;
  onSaved: (result: { stockKg: number; heldKg: number }) => Promise<void>;
  /** The stock shown may be out of date. */
  onFailed: () => Promise<void>;
  onClose: () => void;
}) {
  const [direction, setDirection] = useState<"" | "add" | "remove">("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Stops a second submit before the button has been disabled.
  const sending = useRef(false);

  const changeKg = (direction === "remove" ? -1 : 1) * Number(amount);
  const next = Math.round((stockKg + changeKg) * 100) / 100;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    setError("");
    try {
      const { ok, data } = await sendJson(`/api/admin/products/${id}/stock`, "PATCH", { changeKg });
      if (ok) {
        await onSaved(data);
        return onClose();
      }
      setError(data.error || "Failed to change the stock.");
      await onFailed();
    } catch {
      setError("Could not confirm the change. Check the stock figure before trying again.");
      await onFailed();
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-3 border-t border-mist-200 pt-4">
      <fieldset className="flex gap-6">
        <legend className="label">Change stock</legend>
        {(["add", "remove"] as const).map((value) => (
          <label key={value} className="flex min-h-12 items-center gap-2 text-sm font-semibold">
            <input
              type="radio"
              name={`direction-${id}`}
              className="h-5 w-5 accent-ruby-700"
              checked={direction === value}
              onChange={() => setDirection(value)}
              required
            />
            {value === "add" ? "Add" : "Remove"}
          </label>
        ))}
      </fieldset>
      <Field
        id={`amount-${id}`}
        label="Amount in kg"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0.01"
        max={MAX_STOCK_CHANGE_KG}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        required
      />
      {direction && Number(amount) > 0 && (
        <p aria-live="polite" className="text-lg font-bold">
          {next < 0 ? `Only ${stockKg} kg is in stock.` : `${stockKg} kg → ${next} kg`}
        </p>
      )}
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:flex">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save stock"}
        </button>
        <button type="button" className="btn-outline" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
