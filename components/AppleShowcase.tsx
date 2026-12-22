"use client";

/**
 * Shop section: choose an apple box first, then enter delivery details and pay.
 * Products, prices and stock come only from the database. Saved apples come from this browser.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import CardSkeleton from "./shop/CardSkeleton";
import Checkout from "./shop/Checkout";
import { favouriteButtonId } from "./shop/FavouriteButton";
import ProductCard from "./shop/ProductCard";
import { AskOnWhatsApp } from "./shop/ProductParts";
import { orderStatus, type Product } from "./shop/types";
import { useBoxSelection } from "./shop/useBoxSelection";
import { useFavourites } from "./shop/useFavourites";
import { useHashScroll } from "./shop/useHashScroll";

// A slow connection ends in the error message and "Try again", not a skeleton for ever.
const LOAD_TIMEOUT_MS = 20_000;

const FILTER = "btn-outline aria-pressed:border-pine-800 aria-pressed:bg-pine-800 aria-pressed:text-white";

export default function AppleShowcase() {
  const [products, setProducts] = useState<Product[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const { selection, setSelection, choose } = useBoxSelection();

  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    setState("loading");
    const abort = new AbortController();
    const giveUp = window.setTimeout(() => abort.abort(), LOAD_TIMEOUT_MS);
    try {
      const response = await fetch("/api/products", { cache: "no-store", signal: abort.signal });
      if (!response.ok) throw new Error("Failed to load products");
      setProducts(await response.json());
      setState("ready");
    } catch (error) {
      console.error("Failed to load products:", error);
      setState("error");
    } finally {
      window.clearTimeout(giveUp);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useHashScroll(state !== "loading");

  const allClosed = products.length > 0 && products.every((product) => orderStatus(product).closed);

  const favourites = useFavourites();
  const savedProducts = products.filter((product) => favourites.includes(product.slug));
  const [savedOnly, setSavedOnly] = useState(false);
  const filtered = savedOnly && savedProducts.length > 0;
  const shown = filtered ? savedProducts : products;

  // With nothing left to show, the filter is switched off, so saving again does not hide the rest.
  if (savedOnly && state === "ready" && savedProducts.length === 0) setSavedOnly(false);

  // Set by a heart: which one to keep in place, or move to, once the list has been redrawn.
  const pressed = useRef<{ slug: string; top: number | null } | null>(null);

  function onSavePress(slug: string, button: HTMLButtonElement) {
    // Removing one of several saved apples takes its card away, so focus goes to the next one.
    if (filtered && shown.length > 1) {
      const index = shown.findIndex((product) => product.slug === slug);
      const next = shown[index + 1] ?? shown[index - 1];
      pressed.current = { slug: next.slug, top: null };
    } else {
      pressed.current = { slug, top: button.getBoundingClientRect().top };
    }
  }

  useLayoutEffect(() => {
    const target = pressed.current;
    if (!target) return;
    pressed.current = null;
    const button = document.getElementById(favouriteButtonId(target.slug));
    if (!button) return;
    if (target.top === null) {
      // No gliding: a tap made while the page is still moving misses its button.
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: "nearest", behavior: "instant" });
      return;
    }
    // The filter, or the other cards, appear above: the pressed heart stays where it was.
    window.scrollBy({ top: button.getBoundingClientRect().top - target.top, behavior: "instant" });
  }, [favourites]);

  return (
    <section id="our-apples" className="section">
      <div className="wrap">
        <p className="eyebrow">Shop</p>
        <h2 ref={heading} tabIndex={-1} className="section-title">
          Our apples
        </h2>
        <p className="lead">Choose a box, then tell us where to send it.</p>

        {state === "loading" && (
          <div role="status" className="mt-8 grid gap-6 md:grid-cols-2">
            <span className="sr-only">Loading apples and prices…</span>
            <CardSkeleton />
            <CardSkeleton className="hidden md:block" />
          </div>
        )}

        {state === "error" && (
          <div className="notice-error mt-8">
            <div role="alert">
              <p className="font-bold">We could not load our apples.</p>
              <p>Check your connection and try again, or ask us on WhatsApp.</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  // This button goes away while loading, so keep the keyboard's place.
                  heading.current?.focus({ preventScroll: true });
                  load();
                }}
                className="btn-outline"
              >
                Try again
              </button>
              <AskOnWhatsApp text="Hi! What apples do you have, and at what price?" />
            </div>
          </div>
        )}

        {state === "ready" && products.length === 0 && (
          <div className="notice mt-8">
            <p className="font-bold">No apples are listed right now.</p>
            <AskOnWhatsApp className="mt-3" text="Hi! When will apples be available?" />
          </div>
        )}

        {state === "ready" && allClosed && (
          <div className="notice-warn mt-8">
            <p className="font-bold">The season is closed. We are not taking orders right now.</p>
            <AskOnWhatsApp className="mt-3" text="Hi! When do apple orders open?" />
          </div>
        )}

        {state === "ready" && savedProducts.length > 0 && (
          <div className="mt-8">
            <div role="group" aria-label="Which apples to show" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!filtered} onClick={() => setSavedOnly(false)} className={FILTER}>
                All apples
              </button>
              <button type="button" aria-pressed={filtered} onClick={() => setSavedOnly(true)} className={FILTER}>
                Saved ({savedProducts.length})
              </button>
            </div>
            <p className="mt-2 text-sm text-mist-600">Saved apples stay in this browser only.</p>
          </div>
        )}

        {state === "ready" && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {shown.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selected={selection?.product.id === product.id}
                onChoose={(boxKg) => choose(product, boxKg)}
                onSavePress={(button) => onSavePress(product.slug, button)}
              />
            ))}
          </div>
        )}

        {selection && <Checkout selection={selection} onChange={setSelection} />}

        <p className="mt-8 text-sm">
          <a href="#b2b" className="link inline-flex min-h-12 items-center">
            Looking for wholesale quantities?
          </a>
        </p>
      </div>
    </section>
  );
}
