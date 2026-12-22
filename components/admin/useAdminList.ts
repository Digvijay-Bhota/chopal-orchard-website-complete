"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export type ListPage = { total: number; page: number; pageSize: number };

/** A list whose filters and page number live in the URL of `path`. */
export default function useAdminList<T extends ListPage>(path: string, api: string, failure: string) {
  const router = useRouter();
  const query = useSearchParams().toString();
  // What was loaded, and for which URL.
  const [loaded, setLoaded] = useState<{ query: string; result?: T; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Aborting means a slow, older answer cannot replace a newer one.
    const controller = new AbortController();
    setLoaded(null);
    (async () => {
      try {
        const response = await fetch(query ? `${api}?${query}` : api, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || failure);
        setLoaded({ query, result: data });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setLoaded({ query, error: error instanceof Error ? error.message : failure });
      }
    })();
    return () => controller.abort();
  }, [api, failure, query, attempt]);

  const current = loaded?.query === query ? loaded : null;

  function goTo(nextQuery: string, scroll = false) {
    router.push(nextQuery ? `${path}?${nextQuery}` : path, { scroll });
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
