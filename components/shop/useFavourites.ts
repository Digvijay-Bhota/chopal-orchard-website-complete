"use client";

import { useSyncExternalStore } from "react";
import { createFavourites, FAVOURITES_KEY, NO_FAVOURITES } from "@/lib/favourites";

const favourites = createFavourites(() => window.localStorage);

export const toggleFavourite = favourites.toggle;

function subscribe(listener: () => void) {
  // Other tabs. A null key means everything was cleared.
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVOURITES_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  const unsubscribe = favourites.subscribe(listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    unsubscribe();
  };
}

/** The saved slugs. Empty on the server and while the page starts, so both render the same. */
export const useFavourites = () => useSyncExternalStore(subscribe, favourites.read, () => NO_FAVOURITES);
