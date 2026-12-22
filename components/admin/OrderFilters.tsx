"use client";

import { useEffect, useRef, useState } from "react";
import Field from "@/components/Field";
import { statusLabel, STATUS_LABELS } from "@/lib/orderStatus";

const NAMES = ["status", "from", "to"] as const;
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

type Props = {
  /** What the URL holds now. */
  query: string;
  /** The search text in use. It may be a phone number, so it is never put in a URL. */
  search: string;
  onApply: (query: string, search: string) => void;
};

/** Search, filters and CSV export. */
export default function OrderFilters({ query, search, onApply }: Props) {
  const applied = filterQuery(read(query));
  const [draft, setDraft] = useState(() => read(query));
  const [text, setText] = useState(search);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // The filters last sent to the URL, until they arrive there.
  const pending = useRef<string | null>(null);

  useEffect(() => {
    // An earlier change arriving late must not undo a newer one.
    if (pending.current !== null && pending.current !== applied) return;
    pending.current = null;
    setDraft(read(applied));
  }, [applied]);

  // The filters and search of the last export.
  const exported = useRef("");

  // A change makes an export error out of date. The URL catching up with what was exported does not.
  useEffect(() => {
    const arriving = pending.current !== null && pending.current !== applied;
    if (!arriving && exported.current !== JSON.stringify([applied, search])) setExportError("");
  }, [applied, search]);

  // Back and Forward always win.
  useEffect(() => {
    const onMove = () => (pending.current = null);
    window.addEventListener("popstate", onMove);
    return () => window.removeEventListener("popstate", onMove);
  }, []);

  function send(nextQuery: string, nextSearch: string) {
    const moved = nextQuery !== (pending.current ?? applied);
    if (!moved && nextSearch === search) return;
    if (moved) pending.current = nextQuery;
    onApply(nextQuery, nextSearch);
  }

  function apply(changes: Partial<Filters> = {}) {
    const next = { ...draft, ...changes };
    setDraft(next);
    send(filterQuery(next), text.trim());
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
    // The newest filters, even if they have not reached the URL yet.
    const filters = pending.current ?? applied;
    exported.current = JSON.stringify([filters, search]);
    try {
      const response = await fetch("/api/orders/export", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...read(filters), q: search }),
      });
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
        value={text}
        onChange={(event) => setText(event.target.value)}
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
            setText("");
            // With no filters set, Clear still goes back to page 1.
            if (applied || pending.current) send("", "");
            else onApply("", "");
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
