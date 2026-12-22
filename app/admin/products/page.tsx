"use client";

import { useEffect, useState } from "react";
import { ListSkeleton, LoadError } from "@/components/admin/ListStates";
import ProductForm, { type Product } from "@/components/admin/ProductForm";
import ProductRow from "@/components/admin/ProductRow";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  // A new key empties the "Add a product" form.
  const [added, setAdded] = useState(0);

  async function load() {
    setLoadFailed(false);
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load products");
      setProducts(await response.json());
    } catch (error) {
      console.error(error);
      setLoadFailed(true);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function changed(text: string) {
    setMessage(text);
    await load();
  }

  function startEditing(product: Product) {
    setMessage("");
    setEditing(product);
    // The form sits above the list; bring it into view on small screens.
    setTimeout(() => document.getElementById("edit-product")?.scrollIntoView(), 50);
  }

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Products</h1>

      <div className="sticky top-2 z-10 mt-3" aria-live="polite">
        {message && <p className="notice-success">{message}</p>}
      </div>

      {editing && (
        <section id="edit-product" className="card mt-4">
          <h2 className="mb-4 text-xl">Edit {editing.name}</h2>
          <ProductForm
            key={editing.id}
            product={editing}
            onCancel={() => setEditing(null)}
            onSaved={(name) => {
              setEditing(null);
              changed(`Product "${name}" updated successfully.`);
            }}
          />
        </section>
      )}

      <details className="card mt-4">
        <summary className="cursor-pointer font-semibold">Add a product</summary>
        <div className="mt-4">
          <ProductForm
            key={added}
            onSaved={(name) => {
              setAdded(added + 1);
              changed(`Product "${name}" created successfully.`);
            }}
          />
        </div>
      </details>

      {loadFailed && <LoadError message="Failed to load products." onRetry={load} />}
      {!products && !loadFailed && <ListSkeleton label="Loading products…" />}

      {products && (
        <section className="mt-6 space-y-3" aria-label="All products">
          {products.length === 0 && <p className="notice">No products yet. Add one above.</p>}
          {products.map((product) => (
            <ProductRow
              key={product.id}
              product={product}
              onEdit={() => startEditing(product)}
              onChanged={changed}
              onDeleted={async (text) => {
                if (editing?.id === product.id) setEditing(null);
                await changed(text);
              }}
            />
          ))}
        </section>
      )}
    </main>
  );
}
