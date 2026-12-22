"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import OrderDetails from "@/components/admin/OrderDetails";
import OrderFilters from "@/components/admin/OrderFilters";
import { OrderSummary, StatusSelect, type Order } from "@/components/admin/OrderSummary";

type Result = { orders: Order[]; total: number; page: number; pageSize: number };

function Skeleton() {
  return (
    <div role="status" className="mt-4 space-y-3">
      <span className="sr-only">Loading orders…</span>
      <div className="skeleton h-40" />
      <div className="skeleton h-40" />
    </div>
  );
}

function Orders() {
  const router = useRouter();
  const query = useSearchParams().toString();
  // What was loaded, and for which URL.
  const [loaded, setLoaded] = useState<{ query: string; result?: Result; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    // Aborting means a slow, older answer cannot replace a newer one.
    const controller = new AbortController();
    setLoaded(null);
    setSelected(null);
    setError("");
    (async () => {
      try {
        const response = await fetch(query ? `/api/orders?${query}` : "/api/orders", { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to load orders.");
        setLoaded({ query, result: data });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setLoaded({ query, error: error instanceof Error ? error.message : "Failed to load orders." });
      }
    })();
    return () => controller.abort();
  }, [query, attempt]);

  function change(update: Partial<Order> & { id: string }) {
    const merge = (order: Order) => (order.id === update.id ? { ...order, ...update } : order);
    setSelected((order) => order && merge(order));
    setLoaded(
      (current) =>
        current?.result && { ...current, result: { ...current.result, orders: current.result.orders.map(merge) } }
    );
  }

  async function updateStatus(id: string, status: string) {
    setError("");
    setUpdatingId(id);
    try {
      const response = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to update order status.");
      change({ id, status: data.order.status });
    } catch (error) {
      console.error(error);
      setError(error instanceof Error ? error.message : "Failed to update order status.");
    } finally {
      setUpdatingId(null);
    }
  }

  function goTo(nextQuery: string, scroll: boolean) {
    router.push(nextQuery ? `/admin/orders?${nextQuery}` : "/admin/orders", { scroll });
  }

  function goToPage(page: number) {
    const params = new URLSearchParams(query);
    if (page > 1) params.set("page", String(page));
    else params.delete("page");
    goTo(params.toString(), true);
  }

  const statusSelect = (order: Order) => (
    <StatusSelect order={order} busy={updatingId === order.id} onSelect={(status) => updateStatus(order.id, status)} />
  );

  const errorBox = error && (
    <p role="alert" className="notice-error sticky top-2 z-10 mt-4">
      {error}
    </p>
  );

  if (selected) {
    return (
      <OrderDetails
        key={selected.id}
        order={selected}
        statusSelect={statusSelect(selected)}
        errorBox={errorBox}
        onError={setError}
        onChange={change}
        onBack={() => {
          setSelected(null);
          setError("");
        }}
      />
    );
  }

  const current = loaded?.query === query ? loaded : null;
  const result = current?.result;
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const filtered = ["q", "status", "from", "to"].some((name) => new URLSearchParams(query).get(name));

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Orders</h1>
      <OrderFilters query={query} onApply={(next) => goTo(next, false)} />
      {errorBox}

      {!current && <Skeleton />}
      {current?.error && (
        <div className="mt-4">
          <p role="alert" className="notice-error">
            {current.error}
          </p>
          <button type="button" className="btn-outline mt-3" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )}

      {result && (
        <>
          {result.total === 0 ? (
            <p role="status" className="notice mt-4">
              {filtered ? "No orders match." : "No orders yet."}
            </p>
          ) : (
            <p role="status" className="mt-4 text-sm font-semibold text-mist-700">
              {result.total.toLocaleString("en-IN")} {result.total === 1 ? "order" : "orders"}
            </p>
          )}

          <div className="mt-2 space-y-3">
            {result.orders.map((order) => (
              <article key={order.id} className="card">
                <OrderSummary order={order} />
                {statusSelect(order)}
                <button
                  type="button"
                  className="btn-outline mt-3 w-full"
                  onClick={() => {
                    setError("");
                    setSelected(order);
                    window.scrollTo(0, 0);
                  }}
                >
                  View details
                </button>
              </article>
            ))}
          </div>

          {result.total > 0 && result.page > pages && (
            <div className="notice mt-2">
              <p>There is nothing on page {result.page}.</p>
              <button type="button" className="btn-outline mt-3" onClick={() => goToPage(pages)}>
                Go to the last page
              </button>
            </div>
          )}

          {pages > 1 && result.page <= pages && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-2">
              <button type="button" className="btn-outline" disabled={result.page === 1} onClick={() => goToPage(result.page - 1)}>
                Previous
              </button>
              <p className="text-sm">
                Page {result.page} of {pages}
              </p>
              <button type="button" className="btn-outline" disabled={result.page === pages} onClick={() => goToPage(result.page + 1)}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="wrap max-w-3xl py-8">
          <h1 className="page-title">Orders</h1>
          <Skeleton />
        </main>
      }
    >
      <Orders />
    </Suspense>
  );
}
