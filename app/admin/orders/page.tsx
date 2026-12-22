"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ListSkeleton, LoadError, Pager } from "@/components/admin/ListStates";
import OrderDetails from "@/components/admin/OrderDetails";
import OrderFilters from "@/components/admin/OrderFilters";
import { OrderSummary, StatusSelect, type Order } from "@/components/admin/OrderSummary";
import useAdminList from "@/components/admin/useAdminList";

type Result = { orders: Order[]; total: number; page: number; pageSize: number };

const Skeleton = () => <ListSkeleton label="Loading orders…" />;

function Orders() {
  const router = useRouter();
  // Kept out of the URL, because it may be a customer's phone number.
  const [search, setSearch] = useState("");
  const list = useAdminList<Result>("/admin/orders", "/api/orders", "Failed to load orders.", search);
  const { query, result } = list;
  const [selected, setSelected] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    setSelected(null);
    setError("");
  }, [query, search]);

  // Links saved before the search left the URL may still carry it.
  useEffect(() => {
    const params = new URLSearchParams(query);
    if (!params.has("q")) return;
    params.delete("q");
    const rest = params.toString();
    router.replace(rest ? `/admin/orders?${rest}` : "/admin/orders");
  }, [query, router]);

  function change(update: Partial<Order> & { id: string }) {
    const merge = (order: Order) => (order.id === update.id ? { ...order, ...update } : order);
    setSelected((order) => order && merge(order));
    list.update((current) => ({ ...current, orders: current.orders.map(merge) }));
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

  const filtered = search || ["status", "from", "to"].some((name) => new URLSearchParams(query).get(name));

  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Orders</h1>
      <OrderFilters
        query={query}
        search={search}
        onApply={(nextQuery, nextSearch) => {
          setSearch(nextSearch);
          list.goTo(nextQuery);
        }}
      />
      {errorBox}

      {list.loading && <Skeleton />}
      {list.error && <LoadError message={list.error} onRetry={list.retry} />}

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

          <Pager result={result} onPage={list.goToPage} />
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
