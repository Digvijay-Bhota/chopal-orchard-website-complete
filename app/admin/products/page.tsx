"use client";

import { FormEvent, useEffect, useState } from "react";
import Field from "@/components/Field";
import { stockChange } from "@/lib/stockChange";

type Product = {
  id: string;
  name: string;
  slug: string;
  variety: string;
  tagline: string;
  description: string;
  shortDesc: string;
  pricePerKg: string | number;
  stockKg: string | number;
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

function extraFields(formData: FormData, current?: string) {
  const image = String(formData.get("image") || "").trim();
  return {
    isPreOrder: formData.get("isPreOrder") === "on",
    // Leave other photos alone unless the link actually changed.
    ...(image && image !== current ? { images: [image] } : {}),
    ...Object.fromEntries(DATE_FIELDS.map(([key]) => [key, formData.get(key) || ""])),
  };
}

const VARIETIES = [
  ["ROYAL_DELICIOUS", "Royal Delicious"],
  ["RED_DELICIOUS", "Red Delicious"],
  ["GOLDEN_DELICIOUS", "Golden Delicious"],
  ["DARK_BARON", "Dark Baron"],
  ["FUJI", "Fuji"],
  ["GRANNY_SMITH", "Granny Smith"],
];

function ProductFields({ prefix, product }: { prefix: string; product?: Product }) {
  const text = (name: "name" | "slug" | "tagline", label: string) => (
    <Field id={`${prefix}-${name}`} name={name} label={label} defaultValue={product?.[name]} required />
  );
  const area = (name: "shortDesc" | "description", label: string) => (
    <div className="sm:col-span-2">
      <label htmlFor={`${prefix}-${name}`} className="label">
        {label}
      </label>
      <textarea id={`${prefix}-${name}`} name={name} rows={3} className="input" defaultValue={product?.[name]} required />
    </div>
  );
  const number = (name: "pricePerKg" | "stockKg", label: string) => (
    <Field
      id={`${prefix}-${name}`}
      name={name}
      label={label}
      type="number"
      inputMode="decimal"
      step="0.01"
      defaultValue={product?.[name]}
      required
    />
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {text("name", "Product name")}
      {text("slug", "Slug (used in links)")}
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
      {text("tagline", "Tagline")}
      {area("shortDesc", "Short description")}
      {area("description", "Full description")}
      {number("pricePerKg", "Price per kg (₹)")}
      {number("stockKg", "Stock in kg")}
      <div className="sm:col-span-2">
        <Field id={`${prefix}-image`} name="image" type="url" label="Photo link (https://)" defaultValue={product?.images?.[0] ?? ""} />
      </div>
      {DATE_FIELDS.map(([key, label]) => (
        <Field key={key} id={`${prefix}-${key}`} name={key} type="date" label={label} defaultValue={product?.[key]?.slice(0, 10) ?? ""} />
      ))}
      <label className="flex min-h-12 items-center gap-2 text-sm font-semibold">
        <input name="isPreOrder" type="checkbox" className="h-5 w-5 accent-ruby-700" defaultChecked={product?.isPreOrder} />
        Pre-order
      </label>
    </div>
  );
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [editingProduct, setEditingProduct] =
    useState<Product | null>(null);

  async function loadProducts() {
    try {
      setLoading(true);

      const response = await fetch("/api/products");

      if (!response.ok) {
        throw new Error("Failed to load products");
      }

      const data = await response.json();
      setProducts(data);
    } catch (error) {
      console.error(error);
      setError("Failed to load products.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setError("");

    const form = event.currentTarget;
    const formData = new FormData(form);

    const product = {
      slug: formData.get("slug"),
      name: formData.get("name"),
      variety: formData.get("variety"),
      tagline: formData.get("tagline"),
      description: formData.get("description"),
      shortDesc: formData.get("shortDesc"),
      pricePerKg: Number(formData.get("pricePerKg")),
      stockKg: Number(formData.get("stockKg")),
      ...extraFields(formData),
    };

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(product),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to create product.");
        return;
      }

      setMessage(`Product "${data.name}" created successfully.`);

      form.reset();

      await loadProducts();
    } catch (error) {
      console.error(error);
      setError("Something went wrong.");
    }
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingProduct) {
      return;
    }

    setMessage("");
    setError("");

    const form = event.currentTarget;
    const formData = new FormData(form);

    const updatedProduct = {
      id: editingProduct.id,
      slug: formData.get("slug"),
      name: formData.get("name"),
      variety: formData.get("variety"),
      tagline: formData.get("tagline"),
      description: formData.get("description"),
      shortDesc: formData.get("shortDesc"),
      pricePerKg: Number(formData.get("pricePerKg")),
      ...stockChange(formData.get("stockKg"), editingProduct.stockKg),
      isAvailable: formData.get("isAvailable") === "true",
      ...extraFields(formData, editingProduct.images?.[0]),
    };

    try {
      const response = await fetch("/api/products", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updatedProduct),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to update product.");
        return;
      }

      setMessage(`Product "${data.name}" updated successfully.`);

      setEditingProduct(null);

      await loadProducts();
    } catch (error) {
      console.error(error);
      setError("Something went wrong.");
    }
  }

  function startEditing(product: Product) {
    setMessage("");
    setError("");
    setEditingProduct(product);
    // The form sits above the list; bring it into view on small screens.
    setTimeout(() => document.getElementById("edit-product")?.scrollIntoView(), 50);
  }

    async function handleDelete(product: Product) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"? This action cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/products", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: product.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to delete product.");
        return;
      }

      setMessage(data.message || "Product deleted successfully.");

      if (editingProduct?.id === product.id) {
        setEditingProduct(null);
      }

      await loadProducts();
    } catch (error) {
      console.error(error);
      setError("Something went wrong while deleting the product.");
    }
  }

  function cancelEditing() {
    setEditingProduct(null);
    setMessage("");
    setError("");
  }

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Products</h1>

      <div className="sticky top-2 z-10 mt-3" aria-live="polite">
        {message && <p className="notice-success">{message}</p>}
        {error && (
          <p role="alert" className="notice-error">
            {error}
          </p>
        )}
      </div>

      {editingProduct && (
        <section id="edit-product" className="card mt-4">
          <h2 className="mb-4 text-xl">Edit {editingProduct.name}</h2>
          <form key={editingProduct.id} onSubmit={handleUpdate} className="space-y-4">
            <ProductFields prefix="edit" product={editingProduct} />
            <div>
              <label htmlFor="edit-isAvailable" className="label">
                Availability
              </label>
              <select
                id="edit-isAvailable"
                name="isAvailable"
                className="input"
                defaultValue={editingProduct.isAvailable ? "true" : "false"}
              >
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="submit" className="btn-primary">
                Save Changes
              </button>
              <button type="button" className="btn-outline" onClick={cancelEditing}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <details className="card mt-4">
        <summary className="cursor-pointer font-semibold">Add a product</summary>
        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <ProductFields prefix="new" />
          <button type="submit" className="btn-primary w-full sm:w-auto">
            Create product
          </button>
        </form>
      </details>

      <section className="mt-6 space-y-3" aria-label="All products">
        {loading && products.length === 0 && (
          <div role="status">
            <span className="sr-only">Loading products…</span>
            <div className="skeleton h-28" />
          </div>
        )}
        {!loading && products.length === 0 && !error && (
          <p className="notice">No products yet. Add one above.</p>
        )}
        {!loading && products.length === 0 && error && (
          <button type="button" className="btn-outline" onClick={loadProducts}>
            Try again
          </button>
        )}
        {products.map((product) => (
          <article key={product.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg">{product.name}</h2>
              <span className={`badge ${product.isAvailable ? "bg-pine-100 text-pine-900" : ""}`}>
                {product.isAvailable ? "Available" : "Unavailable"}
              </span>
            </div>
            <p className="mt-1 text-sm text-mist-700">
              ₹{product.pricePerKg} per kg · {product.stockKg} kg in stock
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:flex">
              <button type="button" className="btn-outline" onClick={() => startEditing(product)}>
                Edit
              </button>
              <button type="button" className="btn-danger" onClick={() => handleDelete(product)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
