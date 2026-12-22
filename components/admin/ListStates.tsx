import type { ListPage } from "./useAdminList";

export function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="mt-4 space-y-3">
      <span className="sr-only">{label}</span>
      <div className="skeleton h-40" />
      <div className="skeleton h-40" />
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-4">
      <p role="alert" className="notice-error">
        {message}
      </p>
      <button type="button" className="btn-outline mt-3" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** Previous and Next, and a way back from a page past the end. */
export function Pager({ result, onPage }: { result: ListPage; onPage: (page: number) => void }) {
  const { total, page, pageSize } = result;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  if (total > 0 && page > pages) {
    return (
      <div className="notice mt-2">
        <p>There is nothing on page {page}.</p>
        <button type="button" className="btn-outline mt-3" onClick={() => onPage(pages)}>
          Go to the last page
        </button>
      </div>
    );
  }
  if (pages === 1 || page > pages) return null;

  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-2">
      <button type="button" className="btn-outline" disabled={page === 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <p className="text-sm">
        Page {page} of {pages}
      </p>
      <button type="button" className="btn-outline" disabled={page === pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}
