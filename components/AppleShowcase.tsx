"use client";

/**
 * Shop section: choose an apple box first, then enter delivery details and pay.
 * Products, prices and stock come only from the database.
 */

import { useCallback, useEffect, useState } from "react";
import Checkout from "./shop/Checkout";
import ProductCard from "./shop/ProductCard";
import { AskOnWhatsApp } from "./shop/ProductParts";
import { orderStatus, type Product } from "./shop/types";
import { useBoxSelection } from "./shop/useBoxSelection";
import { useHashScroll } from "./shop/useHashScroll";

export default function AppleShowcase() {
  const [products, setProducts] = useState<Product[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const { selection, setSelection, choose } = useBoxSelection();

  const load = useCallback(async () => {
    setState("loading");
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load products");
      setProducts(await response.json());
      setState("ready");
    } catch (error) {
      console.error("Failed to load products:", error);
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useHashScroll(state !== "loading");

  const allClosed = products.length > 0 && products.every((product) => orderStatus(product).closed);

  return (
    <section id="our-apples" className="section">
      <div className="wrap">
        <p className="eyebrow">Shop</p>
        <h2 className="section-title">Our apples</h2>
        <p className="lead">Choose a box, then tell us where to send it.</p>

        {state === "loading" && (
          <div role="status" className="mt-8 grid gap-6 md:grid-cols-2">
            <span className="sr-only">Loading apples and prices…</span>
            <div className="skeleton h-80" />
            <div className="skeleton hidden h-80 md:block" />
          </div>
        )}

        {state === "error" && (
          <div role="alert" className="notice-error mt-8">
            <p className="font-bold">We could not load our apples.</p>
            <button type="button" onClick={load} className="btn-outline mt-3">
              Try again
            </button>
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

        {state === "ready" && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selected={selection?.product.id === product.id}
                onChoose={(boxKg) => choose(product, boxKg)}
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
