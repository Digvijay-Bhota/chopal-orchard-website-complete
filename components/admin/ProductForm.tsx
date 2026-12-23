"use client";

import { FormEvent, useEffect, useState } from "react";
import Field from "@/components/Field";
import { slugify } from "@/lib/slug";
import PhotoPreview, { changedImages } from "./PhotoPreview";
import { sendJson } from "./sendJson";

export type Product = {
  id: string;
  name: string;
  slug: string;
  variety: string;
  tagline: string;
  description: string;
  shortDesc: string;
  pricePerKg: number;
  stockKg: number;
  isAvailable: boolean;
  isPreOrder: boolean;
  images: string[];
  harvestStart: string | null;
  harvestEnd: string | null;
  preOrderOpens: string | null;
  preOrderCloses: string | null;
};

const DATE_FIELDS = [
  ["harvestStart", "Harvest starts"],
  ["harvestEnd", "Harvest ends"],
  ["preOrderOpens", "Pre-orders open"],
  ["preOrderCloses", "Pre-orders close"],
] as const;

const VARIETIES = [
  ["ROYAL_DELICIOUS", "Royal Delicious"],
  ["RED_DELICIOUS", "Red Delicious"],
  ["GOLDEN_DELICIOUS", "Golden Delicious"],
  ["DARK_BARON", "Dark Baron"],
  ["FUJI", "Fuji"],
  ["GRANNY_SMITH", "Granny Smith"],
  ["CHINESE_GOLDEN", "Chinese Golden"],
  ["GALA", "Gala"],
  ["RED_CHIEF", "Red Chief"],
  ["SUPER_CHIEF", "Super Chief"],
  ["SCARLET_SPUR", "Scarlet Spur"],
  ["OREGON_SPUR", "Oregon Spur"],
  ["JEROMINE", "Jeromine"],
];

/** Adds a product, or edits one when `product` is given. */
export default function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product?: Product;
  onSaved: (name: string) => void;
  onCancel?: () => void;
}) {
  const prefix = product ? "edit" : "new";
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  // A new product's slug follows its name until the admin types their own.
  const [ownSlug, setOwnSlug] = useState(!!product);
  const [image, setImage] = useState(product?.images[0] ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const slugError = error?.field === "slug" ? error.message : undefined;

  useEffect(() => {
    if (slugError) document.getElementById(`${prefix}-slug`)?.focus();
  }, [slugError, prefix]);

  function changeSlug(value: string) {
    setSlug(value);
    if (slugError) setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const images = changedImages(image, product?.images);
    const body = {
      ...(product ? { id: product.id } : { stockKg: Number(form.get("stockKg")) }),
      name,
      slug,
      variety: form.get("variety"),
      tagline: form.get("tagline"),
      description: form.get("description"),
      shortDesc: form.get("shortDesc"),
      pricePerKg: Number(form.get("pricePerKg")),
      isPreOrder: form.get("isPreOrder") === "on",
      ...(images && { images }),
      ...Object.fromEntries(DATE_FIELDS.map(([key]) => [key, form.get(key) || ""])),
    };

    setSaving(true);
    setError(null);
    try {
      const { ok, data } = await sendJson("/api/products", product ? "PUT" : "POST", body);
      if (ok) onSaved(data.name);
      else setError({ message: data.error || "Failed to save the product.", field: data.field });
    } catch {
      setError({ message: "Could not reach the server. Check the list before trying again." });
    } finally {
      setSaving(false);
    }
  }

  const area = (key: "shortDesc" | "description", label: string) => (
    <div className="sm:col-span-2">
      <label htmlFor={`${prefix}-${key}`} className="label">
        {label}
      </label>
      <textarea id={`${prefix}-${key}`} name={key} rows={3} className="input" defaultValue={product?.[key]} required />
    </div>
  );
  const number = (key: "pricePerKg" | "stockKg", label: string) => (
    <Field
      id={`${prefix}-${key}`}
      name={key}
      label={label}
      type="number"
      inputMode="decimal"
      step="0.01"
      min="0"
      defaultValue={product?.[key]}
      required
    />
  );

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${prefix}-name`}
          label="Product name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (!ownSlug) changeSlug(slugify(event.target.value));
          }}
          required
        />
        <Field
          id={`${prefix}-slug`}
          label="Slug (used in links)"
          value={slug}
          onChange={(event) => {
            setOwnSlug(!!product || event.target.value !== "");
            changeSlug(event.target.value);
          }}
          hint={product && slug !== product.slug ? "Old links to this product will stop working." : undefined}
          error={slugError}
          autoCapitalize="none"
          required
        />
        <div>
          <label htmlFor={`${prefix}-variety`} className="label">
            Variety
          </label>
          <select id={`${prefix}-variety`} name="variety" className="input" required defaultValue={product?.variety ?? ""}>
            <option value="" disabled>
              Select variety
            </option>
            {VARIETIES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Field id={`${prefix}-tagline`} name="tagline" label="Tagline" defaultValue={product?.tagline} required />
        {area("shortDesc", "Short description")}
        {area("description", "Full description")}
        {number("pricePerKg", "Price per kg (₹)")}
        {!product && number("stockKg", "Stock in kg")}
        <div className="sm:col-span-2">
          <Field
            id={`${prefix}-image`}
            type="url"
            label="Photo link (https://)"
            value={image}
            onChange={(event) => setImage(event.target.value)}
          />
          <PhotoPreview link={image} />
        </div>
        {DATE_FIELDS.map(([key, label]) => (
          <Field
            key={key}
            id={`${prefix}-${key}`}
            name={key}
            type="date"
            label={label}
            defaultValue={product?.[key]?.slice(0, 10) ?? ""}
          />
        ))}
        <label className="flex min-h-12 items-center gap-2 text-sm font-semibold">
          <input name="isPreOrder" type="checkbox" className="h-5 w-5 accent-ruby-700" defaultChecked={product?.isPreOrder} />
          Pre-order
        </label>
      </div>
      {product && (
        <p className="text-sm text-mist-600">To change stock, use “Adjust stock” on the product in the list.</p>
      )}
      {error && !slugError && (
        <p role="alert" className="notice-error">
          {error.message}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : product ? "Save changes" : "Create product"}
        </button>
        {onCancel && (
          <button type="button" className="btn-outline" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
