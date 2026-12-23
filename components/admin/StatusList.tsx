"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { ListSkeleton, LoadError, Pager } from "./ListStates";
import StatusPicker from "./StatusPicker";
import useAdminList, { type ListPage } from "./useAdminList";

type Item = { id: string; status: string };

type Props<T extends Item> = {
  title: string;
  intro?: string;
  /** The page and its API, such as "/admin/bookings" and "/api/admin/bookings". */
  path: string;
  api: string;
  words: { one: string; many: string; none: string };
  filters: { name: string; label: string; all: string; options: Record<string, string> }[];
  statuses: Record<string, string>;
  nextStatuses: (status: string) => string[];
  /** The details of one card. */
  children: (item: T) => ReactNode;
};

export function Filters({ query, filters, onApply }: { query: string; filters: Props<Item>["filters"]; onApply: (query: string) => void }) {
  // Kept here too, so a second choice made before the URL updates keeps the first.
  const [draft, setDraft] = useState(query);
  useEffect(() => setDraft(query), [query]);
  const params = new URLSearchParams(draft);

  function apply(next: URLSearchParams) {
    next.delete("page");
    setDraft(next.toString());
    onApply(next.toString());
  }

  return (
    <form role="search" className="card mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
      {filters.map(({ name, label, all, options }) => (
        <div key={name}>
          <label htmlFor={`filter-${name}`} className="label">
            {label}
          </label>
          <select
            id={`filter-${name}`}
            className="input"
            value={params.get(name) ?? ""}
            onChange={(event) => {
              const next = new URLSearchParams(draft);
              if (event.target.value) next.set(name, event.target.value);
              else next.delete(name);
              apply(next);
            }}
          >
            <option value="">{all}</option>
            {Object.entries(options).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </div>
      ))}
      {filters.some(({ name }) => params.get(name)) && (
        <button type="button" className="btn-outline sm:col-span-2 sm:justify-self-start" onClick={() => apply(new URLSearchParams())}>
          Clear filters
        </button>
      )}
    </form>
  );
}

function List<T extends Item>({ path, api, words, filters, statuses, nextStatuses, children }: Props<T>) {
  // `notice` replaces the list when there is something to set up first.
  const list = useAdminList<ListPage & { items: T[]; notice?: string }>(path, api, `Failed to load ${words.many}.`);
  const { query, result } = list;
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const filtered = filters.some(({ name }) => new URLSearchParams(query).get(name));

  useEffect(() => setError(""), [query]);

  async function updateStatus({ id, status: from }: T, status: string) {
    setError("");
    setUpdatingId(id);
    const failure = `Failed to update the ${words.one}.`;
    try {
      const response = await fetch(`${api}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, from }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || failure);
      list.update((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === id ? { ...item, status: data.status } : item)),
      }));
    } catch (error) {
      console.error(error);
      setError(error instanceof Error ? error.message : failure);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <>
      <Filters query={query} filters={filters} onApply={(next) => list.goTo(next)} />
      {error && (
        <p role="alert" className="notice-error sticky top-2 z-10 mt-4">
          {error}
        </p>
      )}
      {list.loading && <ListSkeleton label={`Loading ${words.many}…`} />}
      {list.error && <LoadError message={list.error} onRetry={list.retry} />}

      {result?.notice && (
        <p role="status" className="notice mt-4 break-words">
          {result.notice}
        </p>
      )}
      {result && !result.notice && (
        <>
          {result.total === 0 ? (
            <p role="status" className="notice mt-4">
              {filtered ? `No ${words.many} match.` : words.none}
            </p>
          ) : (
            <p role="status" className="mt-4 text-sm font-semibold text-mist-700">
              {result.total.toLocaleString("en-IN")} {result.total === 1 ? words.one : words.many}
            </p>
          )}

          <div className="mt-2 space-y-3">
            {result.items.map((item) => (
              <article key={item.id} className="card">
                <span className="badge">{statuses[item.status] ?? item.status}</span>
                {children(item)}
                <StatusPicker
                  id={`status-${item.id}`}
                  options={nextStatuses(item.status).map((status) => [status, statuses[status]])}
                  busy={updatingId === item.id}
                  onSelect={(status) => updateStatus(item, status)}
                />
              </article>
            ))}
          </div>

          <Pager result={result} onPage={list.goToPage} />
        </>
      )}
    </>
  );
}

/** A filtered, paged list of requests whose status the admin moves along. */
export default function StatusList<T extends Item>(props: Props<T>) {
  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">{props.title}</h1>
      {props.intro && <p className="mt-2 text-sm text-mist-700">{props.intro}</p>}
      <Suspense fallback={<ListSkeleton label={`Loading ${props.words.many}…`} />}>
        <List {...props} />
      </Suspense>
    </main>
  );
}
