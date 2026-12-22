"use client";

import Link from "next/link";
import { ComponentProps, FormEvent, useEffect, useState } from "react";
import Field from "@/components/Field";
import PhotoPreview, { changedImages } from "./PhotoPreview";
import { sendJson } from "./sendJson";

export type Batch = {
  id: string;
  batchCode: string;
  productId: string;
  product: { name: string };
  harvestDate: string;
  treeBlock: string;
  farmerName: string;
  farmerNotes: string | null;
  altitudeMeters: number;
  pickedBy: string[];
  packedDate: string;
  packedBy: string;
  coldStorageDays: number;
  images: string[];
  isVerified: boolean;
};

/** Fields that show their own error. */
const INPUTS = ["batchCode", "harvestDate", "treeBlock", "packedDate", "farmerName", "altitudeMeters", "packedBy", "coldStorageDays"];

/** Adds a batch, or edits one when `batch` is given. */
export default function BatchForm({
  batch,
  products,
  onSaved,
  onCancel,
}: {
  batch?: Batch;
  products: { id: string; name: string }[];
  onSaved: (code: string) => void;
  onCancel?: () => void;
}) {
  const prefix = batch ? "edit" : "new";
  const [code, setCode] = useState(batch?.batchCode ?? "");
  const [image, setImage] = useState(batch?.images[0] ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  useEffect(() => {
    if (error?.field) document.getElementById(`${prefix}-${error.field}`)?.focus();
  }, [error, prefix]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const images = changedImages(image, batch?.images);
    const body = {
      batchCode: code,
      productId: text("productId"),
      harvestDate: text("harvestDate"),
      treeBlock: text("treeBlock"),
      packedDate: text("packedDate"),
      farmerName: text("farmerName"),
      altitudeMeters: Number(text("altitudeMeters")),
      packedBy: text("packedBy"),
      farmerNotes: text("farmerNotes"),
      pickedBy: text("pickedBy"),
      // Left empty means none.
      coldStorageDays: Number(text("coldStorageDays")),
      isVerified: form.get("isVerified") === "on",
      ...(images && { images }),
    };

    setSaving(true);
    setError(null);
    try {
      const { ok, data } = await sendJson(
        batch ? `/api/admin/batches/${batch.id}` : "/api/admin/batches",
        batch ? "PUT" : "POST",
        body
      );
      if (ok) onSaved(data.batchCode);
      else setError({ message: data.error || "Failed to save the batch.", field: data.field });
    } catch {
      setError({ message: "Could not reach the server. Check the list before trying again." });
    } finally {
      setSaving(false);
    }
  }

  const field = (name: keyof Batch, label: string, props: ComponentProps<"input"> & { hint?: string } = {}) => (
    <Field
      id={`${prefix}-${name}`}
      name={name}
      label={label}
      defaultValue={String(batch?.[name] ?? "")}
      error={error?.field === name ? error.message : undefined}
      required
      {...props}
    />
  );
  const day = (name: "harvestDate" | "packedDate", label: string) =>
    field(name, label, { type: "date", defaultValue: batch?.[name].slice(0, 10) ?? "" });

  const renamed = batch && code.trim().toUpperCase() !== batch.batchCode;

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-1 font-semibold">Shown to customers</legend>
        <p className="text-sm text-mist-600 sm:col-span-2">
          “Trace your box” shows the batch code, product name, variety, harvest date, tree block, farmer notes, photo and
          whether the batch is verified.
        </p>
        {field("batchCode", "Batch code", {
          value: code,
          defaultValue: undefined,
          onChange: (event) => setCode(event.target.value),
          autoCapitalize: "characters",
          autoComplete: "off",
          hint: renamed
            ? `Boxes already labelled ${batch.batchCode} will not be found.`
            : "3 to 40 letters, numbers or dashes. Saved in capitals.",
        })}
        <div>
          <label htmlFor={`${prefix}-productId`} className="label">
            Product
          </label>
          <select id={`${prefix}-productId`} name="productId" className="input" required defaultValue={batch?.productId ?? ""}>
            <option value="" disabled>
              Select product
            </option>
            {products.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        {day("harvestDate", "Harvest date")}
        {field("treeBlock", "Tree block")}
        <div className="sm:col-span-2">
          <label htmlFor={`${prefix}-farmerNotes`} className="label">
            Farmer notes (optional)
          </label>
          <textarea
            id={`${prefix}-farmerNotes`}
            name="farmerNotes"
            rows={3}
            className="input"
            defaultValue={batch?.farmerNotes ?? ""}
          />
        </div>
        <div className="sm:col-span-2">
          <Field
            id={`${prefix}-image`}
            type="url"
            label="Photo link (https://, optional)"
            value={image}
            onChange={(event) => setImage(event.target.value)}
          />
          <PhotoPreview link={image} />
        </div>
        <label className="flex min-h-12 items-center gap-3 text-sm font-semibold sm:col-span-2">
          <input
            name="isVerified"
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-ruby-700"
            defaultChecked={batch?.isVerified}
          />
          Checked: customers will see “Verified harvest batch”
        </label>
      </fieldset>

      <fieldset className="grid gap-4 border-t border-mist-200 pt-4 sm:grid-cols-2">
        <legend className="sr-only">Private records</legend>
        <p className="font-semibold sm:col-span-2" aria-hidden>
          Private records (customers do not see these)
        </p>
        {field("farmerName", "Farmer name")}
        {field("altitudeMeters", "Altitude in metres", { type: "number", inputMode: "numeric", min: 1, max: 9000, step: 1 })}
        {day("packedDate", "Packed date")}
        {field("packedBy", "Packed by")}
        {field("pickedBy", "Picked by (optional)", {
          defaultValue: batch?.pickedBy.join(", ") ?? "",
          hint: "Names, separated by commas.",
          required: false,
        })}
        {field("coldStorageDays", "Cold storage days (optional)", {
          type: "number",
          inputMode: "numeric",
          min: 0,
          max: 3650,
          step: 1,
          required: false,
        })}
      </fieldset>

      {error && !INPUTS.includes(error.field ?? "") && (
        <p role="alert" className="notice-error">
          {error.message}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : batch ? "Save batch" : "Create batch"}
        </button>
        {onCancel && (
          <button type="button" className="btn-outline" onClick={onCancel}>
            Cancel
          </button>
        )}
        <Link href="/#traceability" className="link inline-flex min-h-6 items-center text-sm">
          Open “Trace your box”
        </Link>
      </div>
    </form>
  );
}
