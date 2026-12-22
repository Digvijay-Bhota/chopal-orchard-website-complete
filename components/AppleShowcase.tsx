"use client";

/**
 * Shop section: choose an apple box first, then enter delivery details and pay.
 * Products, prices and stock come only from the database.
 */

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { seasonState } from "@/lib/season";
import { BOX_SIZES_KG, MAX_BOXES } from "@/lib/boxes";
import { whatsappLink } from "@/lib/site";

interface Product {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  pricePerKg: number;
  comparePrice: number | null;
  stockKg: number;
  isAvailable: boolean;
  isPreOrder: boolean;
  preOrderOpens: string | null;
  preOrderCloses: string | null;
  harvestStart: string | null;
  harvestEnd: string | null;
  images: string[];
}

interface Selection {
  product: Product;
  boxKg: number;
  boxes: number;
}

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

const day = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function orderStatus(product: Product) {
  const season = seasonState(product);
  if (season === "closed") return { canOrder: false, label: "Season closed" };
  if (!product.isAvailable && !product.isPreOrder) return { canOrder: false, label: "Not available" };
  if (product.stockKg < BOX_SIZES_KG[0]) return { canOrder: false, label: "Sold out" };
  return { canOrder: true, label: season === "preorder" ? "Pre-order" : "In season" };
}

const inputClass =
  "w-full rounded-xl border border-mist-300 bg-white px-4 py-3 text-base text-mist-900 focus:border-ruby-500 focus:ring-2 focus:ring-ruby-500/30 outline-none";

// ─── Product card ──────────────────────────────

function ProductCard({
  product,
  selected,
  onChoose,
}: {
  product: Product;
  selected: boolean;
  onChoose: (boxKg: number) => void;
}) {
  const status = orderStatus(product);

  return (
    <article
      className={`bg-white rounded-3xl overflow-hidden border-2 ${
        selected ? "border-ruby-700" : "border-mist-200"
      }`}
    >
      {product.images[0] ? (
        <img src={product.images[0]} alt={product.name} className="h-56 w-full object-cover" />
      ) : (
        <div className="h-56 flex items-center justify-center bg-mist-200 text-mist-600 text-sm">
          Photo coming soon
        </div>
      )}
      <div className="p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-ruby-700 mb-1">{status.label}</p>
        <h3 className="font-serif text-xl font-bold text-mist-900">{product.name}</h3>
        <p className="text-sm text-mist-600 mb-2">{product.tagline}</p>
        <p className="text-sm text-mist-600 mb-4">{product.description}</p>
        {product.harvestStart && product.harvestEnd && (
          <p className="text-xs text-mist-600 mb-2">
            Harvest: {day(product.harvestStart)} to {day(product.harvestEnd)}
          </p>
        )}
        <p className="text-lg font-bold text-mist-900 mb-4">
          {rupees(product.pricePerKg)} / kg
          {product.comparePrice && (
            <span className="ml-2 text-sm font-normal text-mist-500 line-through">
              {rupees(product.comparePrice)}
            </span>
          )}
        </p>

        {status.canOrder ? (
          <div className="grid grid-cols-2 gap-3">
            {BOX_SIZES_KG.map((kg) => (
              <button
                key={kg}
                type="button"
                disabled={product.stockKg < kg}
                onClick={() => onChoose(kg)}
                className="rounded-xl bg-ruby-700 hover:bg-ruby-600 text-white px-3 py-3 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {kg} kg box
                <span className="block text-xs font-normal">{rupees(product.pricePerKg * kg)}</span>
              </button>
            ))}
          </div>
        ) : (
          <a
            href={whatsappLink(`Hi! When can I order ${product.name} apples?`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 underline"
          >
            <MessageCircle className="w-4 h-4" /> Ask on WhatsApp
          </a>
        )}
      </div>
    </article>
  );
}

// ─── Checkout ──────────────────────────────────

const FIELDS = [
  { name: "guestName", label: "Full name", type: "text", autoComplete: "name" },
  { name: "guestEmail", label: "Email", type: "email", autoComplete: "email" },
  { name: "guestPhone", label: "Phone", type: "tel", autoComplete: "tel" },
  { name: "shippingAddress", label: "Address", type: "text", autoComplete: "street-address" },
  { name: "shippingCity", label: "City", type: "text", autoComplete: "address-level2" },
  { name: "shippingState", label: "State", type: "text", autoComplete: "address-level1" },
  { name: "shippingPincode", label: "Pincode (6 digits)", type: "text", autoComplete: "postal-code" },
] as const;

type Details = Record<(typeof FIELDS)[number]["name"], string>;

const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.name, ""])) as Details;

function Checkout({
  selection,
  onChange,
}: {
  selection: Selection;
  onChange: (selection: Selection) => void;
}) {
  const router = useRouter();
  const [details, setDetails] = useState<Details>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // Set once Razorpay reports success. Never cleared: paying again could charge twice.
  const [confirming, setConfirming] = useState(false);
  // Sent on retry so the server can release this browser's earlier stock hold.
  const previousOrder = useRef<{ dbOrderId: string; razorpayOrderId: string } | null>(null);

  const { product, boxKg, boxes } = selection;
  const quantityKg = boxKg * boxes;
  const total = product.pricePerKg * quantityKg;
  const maxBoxes = Math.max(1, Math.min(MAX_BOXES, Math.floor(product.stockKg / boxKg)));

  async function verify(response: any, dbOrderId: string) {
    const successUrl = (id: string) => `/checkout/success?orderId=${encodeURIComponent(id)}`;
    try {
      const res = await fetch("/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: response?.razorpay_order_id,
          razorpay_payment_id: response?.razorpay_payment_id,
          razorpay_signature: response?.razorpay_signature,
        }),
      });
      const data = await res.json().catch(() => null);

      // Still being captured: the success page keeps checking.
      if (data?.pending) return router.push(successUrl(dbOrderId));

      if (!res.ok || !data?.success) {
        setMessage(data?.error || "We could not verify your payment. Please contact us before paying again.");
        return;
      }
      router.push(successUrl(data.orderId || dbOrderId));
    } catch (error) {
      console.error("[PAYMENT_VERIFICATION_ERROR]", error);
      setMessage("We could not verify your payment. Please contact us before paying again.");
    }
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (confirming) return;
    setMessage("");

    if (!(window as any).Razorpay) {
      setMessage("Payment is still loading. Please try again in a moment.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...details,
          productSlug: product.slug,
          quantityKg,
          previousDbOrderId: previousOrder.current?.dbOrderId,
          previousRazorpayOrderId: previousOrder.current?.razorpayOrderId,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.razorpayOrderId) {
        setMessage(data?.error || "Could not start the payment. Please try again.");
        return;
      }

      previousOrder.current = { dbOrderId: data.dbOrderId, razorpayOrderId: data.razorpayOrderId };

      const razorpay = new (window as any).Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "Chopal Apple Orchard",
        description: `${product.name}, ${boxes} × ${boxKg} kg`,
        order_id: data.razorpayOrderId,
        // Seconds. Matches the 15 minute stock hold on the server.
        timeout: 900,
        prefill: { name: details.guestName, email: details.guestEmail, contact: details.guestPhone },
        handler: (response: any) => {
          setConfirming(true);
          verify(response, data.dbOrderId);
        },
        theme: { color: "#a82626" },
      });
      razorpay.on("payment.failed", (response: any) => {
        setMessage(response?.error?.description || "Payment failed. Please try again.");
      });
      razorpay.open();
    } catch (error) {
      console.error("[PAYMENT_TRIGGER_ERROR]", error);
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      id="checkout"
      onSubmit={pay}
      className="mt-10 bg-white rounded-3xl border border-mist-200 p-6 md:p-8 scroll-mt-6"
    >
      <h3 className="font-serif text-2xl font-bold text-mist-900 mb-1">Your order</h3>
      <p className="text-mist-700 mb-4">
        {product.name}, {boxKg} kg box
      </p>

      <div className="flex flex-wrap items-end gap-4 mb-6">
        <label className="text-sm font-semibold text-mist-700">
          Box size
          <select
            value={boxKg}
            onChange={(e) => onChange({ product, boxKg: Number(e.target.value), boxes: 1 })}
            className={inputClass}
          >
            {BOX_SIZES_KG.filter((kg) => kg <= product.stockKg).map((kg) => (
              <option key={kg} value={kg}>
                {kg} kg
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-mist-700">
          Boxes
          <select
            value={boxes}
            onChange={(e) => onChange({ product, boxKg, boxes: Number(e.target.value) })}
            className={inputClass}
          >
            {Array.from({ length: maxBoxes }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xl font-bold text-mist-900 pb-3">Total {rupees(total)}</p>
      </div>

      <h4 className="font-semibold text-mist-900 mb-3">Delivery details</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FIELDS.map((field) => (
          <label key={field.name} className="block text-sm font-semibold text-mist-700">
            {field.label}
            <input
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              required
              pattern={field.name === "shippingPincode" ? "[0-9]{6}" : undefined}
              inputMode={field.name === "shippingPincode" ? "numeric" : undefined}
              value={details[field.name]}
              onChange={(e) => setDetails({ ...details, [field.name]: e.target.value })}
              className={inputClass}
            />
          </label>
        ))}
      </div>

      {message && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {message}
        </p>
      )}

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={busy || confirming || quantityKg > product.stockKg}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-ruby-700 hover:bg-ruby-600 text-white px-6 py-3 font-semibold disabled:opacity-50"
        >
          {(busy || (confirming && !message)) && <Loader2 className="w-4 h-4 animate-spin" />}
          {confirming ? "Confirming payment" : `Pay ${rupees(total)}`}
        </button>
        <a
          href={whatsappLink(
            `Hi! I want to order ${boxes} × ${boxKg} kg of ${product.name} apples.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 text-emerald-800 px-6 py-3 font-semibold"
        >
          <MessageCircle className="w-4 h-4" /> Order on WhatsApp
        </a>
      </div>
      <p className="mt-3 text-xs text-mist-600">
        See our <a className="underline" href="/shipping">shipping</a>,{" "}
        <a className="underline" href="/refund">refund</a> and{" "}
        <a className="underline" href="/terms">terms</a> pages.
      </p>
    </form>
  );
}

// ─── Section ───────────────────────────────────

export default function AppleShowcase() {
  const [products, setProducts] = useState<Product[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch("/api/products", { cache: "no-store" });
        if (!response.ok) throw new Error("Failed to load products");
        setProducts(await response.json());
        setState("ready");
      } catch (error) {
        console.error("Failed to load products:", error);
        setState("error");
      }
    }
    load();
  }, []);

  function choose(product: Product, boxKg: number) {
    setSelection({ product, boxKg, boxes: 1 });
    // Wait for the form to appear before scrolling to it.
    setTimeout(() => document.getElementById("checkout")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <section id="our-apples" className="py-24 px-6 md:px-12 bg-mist-50">
      <div className="mx-auto max-w-7xl">
        <div className="text-center mb-12">
          <h2 className="font-serif text-4xl md:text-5xl font-bold text-mist-900 mb-3">Our Apples</h2>
          <p className="text-mist-600">Choose a box, then tell us where to send it.</p>
        </div>

        {state === "loading" && <p className="text-center text-mist-600">Loading current prices...</p>}
        {state === "error" && (
          <p role="alert" className="text-center text-mist-700">
            We could not load our apples. Please refresh the page.
          </p>
        )}
        {state === "ready" && products.length === 0 && (
          <p className="text-center text-mist-600">No apples are listed right now.</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              selected={selection?.product.id === product.id}
              onChoose={(boxKg) => choose(product, boxKg)}
            />
          ))}
        </div>

        {selection && <Checkout selection={selection} onChange={setSelection} />}

        <p className="mt-12 text-center">
          <a href="#b2b" className="text-ruby-700 font-semibold underline">
            Looking for wholesale quantities?
          </a>
        </p>
      </div>
    </section>
  );
}
