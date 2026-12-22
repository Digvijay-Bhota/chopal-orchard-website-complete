/** Saved apples, kept in this browser only: a list of product slugs. Nothing is sent anywhere. */

import { SLUG } from "./slug";

export const FAVOURITES_KEY = "chopal.favourites";
export const MAX_FAVOURITES = 50;
export const NO_FAVOURITES: string[] = [];

type Store = Pick<Storage, "getItem" | "setItem">;

/** Reads a stored list. Anything unexpected is dropped. */
export function parseFavourites(text: string | null): string[] {
  try {
    const value: unknown = JSON.parse(text ?? "[]");
    if (!Array.isArray(value)) return NO_FAVOURITES;
    const slugs = value.filter((item): item is string => typeof item === "string" && SLUG.test(item));
    return [...new Set(slugs)].slice(-MAX_FAVOURITES);
  } catch {
    return NO_FAVOURITES;
  }
}

/** Removes the apple if it is saved, otherwise adds it. When full, the oldest one goes. */
export const toggled = (list: string[], slug: string) =>
  list.includes(slug) ? list.filter((item) => item !== slug) : [...list, slug].slice(-MAX_FAVOURITES);

/**
 * `storage` is a function because a browser that blocks storage throws as soon as it is asked for.
 * If it cannot save, the list is kept in memory until the page is left.
 */
export function createFavourites(storage: () => Store) {
  const listeners = new Set<() => void>();
  let unsaved: string | null = null;
  let text: string | null = null;
  let list = NO_FAVOURITES;

  /** The same array until the stored text changes, as useSyncExternalStore needs. */
  function read() {
    let next = unsaved;
    if (next === null) {
      try {
        next = storage().getItem(FAVOURITES_KEY);
      } catch {}
    }
    if (next !== text) {
      text = next;
      list = parseFavourites(next);
    }
    return list;
  }

  function toggle(slug: string) {
    const next = JSON.stringify(toggled(read(), slug));
    try {
      storage().setItem(FAVOURITES_KEY, next);
      unsaved = null;
    } catch {
      unsaved = next;
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }

  return { read, toggle, subscribe };
}
