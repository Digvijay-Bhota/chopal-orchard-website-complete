"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export type ListPage = { total: number; page: number; pageSize: number };

/**
 * A list whose filters and page number live in the URL of `path`.
 * `search` is private text: with it, everything is sent as a JSON body and it never enters a URL.
 */
export default function useAdminList<T extends ListPage>(path: string, api: string, failure: string, search?: string) {
  const query = useSearchParams().toString();
  // What was loaded, and for which URL and search.
  const [loaded, setLoaded] = useState<{ query: string; search?: string; result?: T; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Aborting means a slow, older answer cannot replace a newer one.
    const controller = new AbortController();
    setLoaded(null);
    (async () => {
      try {
        const options = { cache: "no-store", signal: controller.signal } as const;
        const response =
          search === undefined
            ? await fetch(query ? `${api}?${query}` : api, options)
            : await fetch(api, {
                ...options,
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...Object.fromEntries(new URLSearchParams(query)), q: search }),
              });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || failure);
        setLoaded({ query, search, result: data });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setLoaded({ query, search, error: error instanceof Error ? error.message : failure });
      }
    })();
    return () => controller.abort();
  }, [api, failure, query, search, attempt]);

  const current = loaded?.query === query && loaded.search === search ? loaded : null;

  // Only the address changes, which useSearchParams follows. router.push would also ask the server
  // for this page again, and changes made while that is pending can be lost or reload the page.
  function goTo(nextQuery: string, scroll = false) {
    window.history.pushState(null, "", nextQuery ? `${path}?${nextQuery}` : path);
    if (scroll) window.scrollTo(0, 0);
  }

  return {
    query,
    loading: !current,
    result: current?.result,
    error: current?.error,
    retry: () => setAttempt((count) => count + 1),
    update: (change: (result: T) => T) =>
      setLoaded((now) => (now?.result ? { ...now, result: change(now.result) } : now)),
    goTo,
    goToPage(page: number) {
      const params = new URLSearchParams(query);
      if (page > 1) params.set("page", String(page));
      else params.delete("page");
      goTo(params.toString(), true);
    },
  };
}
