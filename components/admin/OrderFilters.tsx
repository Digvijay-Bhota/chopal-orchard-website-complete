"use client";

import { useEffect, useState } from "react";
import Field from "@/components/Field";
import { statusLabel, STATUS_LABELS } from "@/lib/orderStatus";

const NAMES = ["q", "status", "from", "to"] as const;
type Filters = Record<(typeof NAMES)[number], string>;

function read(query: string) {
  const params = new URLSearchParams(query);
  return Object.fromEntries(NAMES.map((name) => [name, params.get(name) ?? ""])) as Filters;
}

/** The filters in a query string, without the page number. */
function filterQuery(filters: Filters) {
  return new URLSearchParams(
    NAMES.filter((name) => filters[name].trim()).map((name) => [name, filters[name].trim()])
  ).toString();
}

/** A date input reports years like 0002 while the year is still being typed. */
const complete = (date: string) => date === "" || date.startsWith("20");

/** Search, filters and CSV export. `query` is what the URL holds now. */
export default function OrderFilters({ query, onApply }: { query: string; onApply: (query: string) => void }) {
  const applied = filterQuery(read(query));
  const [draft, setDraft] = useState(() => read(query));
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    setDraft(read(applied));
    setExportError("");
  }, [applied]);

  function apply(changes: Partial<Filters> = {}) {
    const next = { ...draft, ...changes };
    setDraft(next);
    const nextQuery = filterQuery(next);
    if (nextQuery !== applied) onApply(nextQuery);
  }

  const dateField = (name: "from" | "to", label: string) => (
    <Field
      id={`order-${name}`}
      type="date"
      label={label}
      value={draft[name]}
      onChange={(event) => {
        const date = event.target.value;
        if (date && complete(date)) apply({ [name]: date });
        else setDraft({ ...draft, [name]: date });
      }}
      onBlur={() => complete(draft[name]) && apply()}
    />
  );

  async function exportCsv() {
    setExporting(true);
    setExportError("");
    try {
      const response = await fetch(`/api/orders/export?${applied}`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to export orders.");
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = response.headers.get("Content-Disposition")?.match(/filename="(.+?)"/)?.[1] ?? "orders.csv";
      link.click();
      // Revoked later, because some browsers start the download after the click returns.
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch (error) {
      console.error(error);
      setExportError(error instanceof Error ? error.message : "Failed to export orders.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <form
      role="search"
      className="card mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <Field
        id="order-search"
        type="search"
        label="Search"
        placeholder="Order number, name or phone"
        maxLength={100}
        value={draft.q}
        onChange={(event) => setDraft({ ...draft, q: event.target.value })}
      />
      <div>
        <label htmlFor="order-status" className="label">
          Status
        </label>
        <select
          id="order-status"
          className="input"
          value={draft.status}
          onChange={(event) => apply({ status: event.target.value })}
        >
          <option value="">All orders</option>
          <option value="to-ship">Paid, not shipped</option>
          <option value="refund">Refund required</option>
          <optgroup label="Order status">
            {Object.keys(STATUS_LABELS).map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {dateField("from", "From date")}
        {dateField("to", "To date")}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button type="submit" className="btn-primary col-span-2">
          Search
        </button>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            setDraft(read(""));
            onApply("");
          }}
        >
          Clear
        </button>
        <button type="button" className="btn-outline sm:ml-auto" disabled={exporting} onClick={exportCsv}>
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      {exportError && (
        <p role="alert" className="notice-error">
          {exportError}
        </p>
      )}
    </form>
  );
}
