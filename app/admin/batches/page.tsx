"use client";

import Link from "next/link";
import { FormEvent, Suspense, useEffect, useState } from "react";
import BatchForm, { type Batch } from "@/components/admin/BatchForm";
import Details from "@/components/admin/Details";
import { ListSkeleton, LoadError, Pager } from "@/components/admin/ListStates";
import useAdminList, { type ListPage } from "@/components/admin/useAdminList";
import { calendarDate } from "@/lib/format";

type Product = { id: string; name: string };

function Batches() {
  const list = useAdminList<ListPage & { items: Batch[] }>("/admin/batches", "/api/admin/batches", "Failed to load batches.");
  const { query, result } = list;
  const params = new URLSearchParams(query);
  const filtered = params.has("q") || params.has("productId");

  const [products, setProducts] = useState<Product[] | null>(null);
  const [productsFailed, setProductsFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Batch | null>(null);
  // A new key empties the "Add a batch" form.
  const [added, setAdded] = useState(0);

  async function loadProducts() {
    setProductsFailed(false);
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load products");
      setProducts(await response.json());
    } catch (error) {
      console.error(error);
      setProductsFailed(true);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  function saved(code: string) {
    setEditing(null);
    setMessage(`Batch ${code} saved.`);
    list.retry();
  }

  function startEditing(batch: Batch) {
    setMessage("");
    setEditing(batch);
    setTimeout(() => document.getElementById("edit-batch")?.scrollIntoView(), 50);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, name) => {
      if (String(value).trim()) next.set(name, String(value).trim());
    });
    list.goTo(next.toString());
  }

  return (
    <>
      <div className="sticky top-2 z-10 mt-3" aria-live="polite">
        {message && <p className="notice-success">{message}</p>}
      </div>

      {productsFailed && <LoadError message="Failed to load products." onRetry={loadProducts} />}
      {products?.length === 0 && (
        <p className="notice mt-4">
          A batch belongs to a product.{" "}
          <Link href="/admin/products" className="link">
            Add a product first
          </Link>
          .
        </p>
      )}

      {editing && products && (
        <section id="edit-batch" className="card mt-4">
          <h2 className="mb-4 break-all text-xl">Edit {editing.batchCode}</h2>
          <BatchForm key={editing.id} batch={editing} products={products} onSaved={saved} onCancel={() => setEditing(null)} />
        </section>
      )}

      {!!products?.length && (
        <details className="card mt-4">
          <summary className="cursor-pointer font-semibold">Add a batch</summary>
          <div className="mt-4">
            <BatchForm
              key={added}
              products={products}
              onSaved={(code) => {
                setAdded(added + 1);
                saved(code);
              }}
            />
          </div>
        </details>
      )}

      {/* Keyed so the fields follow the URL, including Back and Forward. */}
      <form key={`${query}-${products?.length}`} role="search" className="card mt-4 grid gap-3 sm:grid-cols-2" onSubmit={search}>
        <div>
          <label htmlFor="filter-q" className="label">
            Batch code
          </label>
          <input id="filter-q" name="q" type="search" maxLength={40} className="input" defaultValue={params.get("q") ?? ""} />
        </div>
        <div>
          <label htmlFor="filter-productId" className="label">
            Product
          </label>
          <select id="filter-productId" name="productId" className="input" defaultValue={params.get("productId") ?? ""}>
            <option value="">All products</option>
            {products?.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-3 sm:col-span-2">
          <button type="submit" className="btn-outline">
            Search
          </button>
          {filtered && (
            <button type="button" className="btn-outline" onClick={() => list.goTo("")}>
              Clear
            </button>
          )}
        </div>
      </form>

      {list.loading && <ListSkeleton label="Loading batches…" />}
      {list.error && <LoadError message={list.error} onRetry={list.retry} />}

      {result && (
        <>
          {result.total === 0 ? (
            <p role="status" className="notice mt-4">
              {filtered ? "No batches match." : "No batches yet."}
            </p>
          ) : (
            <p role="status" className="mt-4 text-sm font-semibold text-mist-700">
              {result.total.toLocaleString("en-IN")} {result.total === 1 ? "batch" : "batches"}
            </p>
          )}

          <div className="mt-2 space-y-3">
            {result.items.map((batch) => (
              <article key={batch.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 break-all font-mono text-lg">{batch.batchCode}</h2>
                  <span className={`badge ${batch.isVerified ? "bg-pine-100 text-pine-900" : ""}`}>
                    {batch.isVerified ? "Checked" : "Not checked"}
                  </span>
                </div>
                <Details
                  rows={[
                    ["Product", batch.product.name],
                    ["Tree block", batch.treeBlock],
                    ["Harvest date", calendarDate(batch.harvestDate)],
                    ["Packed date", calendarDate(batch.packedDate)],
                  ]}
                />
                <button
                  type="button"
                  className="btn-outline mt-3"
                  aria-label={`Edit batch ${batch.batchCode}`}
                  onClick={() => startEditing(batch)}
                >
                  Edit
                </button>
              </article>
            ))}
          </div>

          <Pager result={result} onPage={list.goToPage} />
        </>
      )}
    </>
  );
}

export default function AdminBatchesPage() {
  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Batches</h1>
      <p className="mt-2 text-sm text-mist-700">
        A batch is what a customer finds with the code on their box.{" "}
        <Link href="/#traceability" className="link">
          Try “Trace your box”
        </Link>
      </p>
      <Suspense fallback={<ListSkeleton label="Loading batches…" />}>
        <Batches />
      </Suspense>
    </main>
  );
}
