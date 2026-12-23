import type { Dashboard } from "@/lib/dashboard";
import type { Period } from "@/lib/dashboardChart";
import { rupees } from "@/lib/format";

/** The best sellers of the period as horizontal bars, with the figures written out. */
export default function TopProducts({ period, products, otherProducts }: { period: Period } & Dashboard["topProducts"][Period]) {
  const best = products[0]?.revenue || 1;

  return (
    <section className="card" aria-labelledby="top-products">
      <h2 id="top-products" className="text-lg">Top products</h2>
      <p className="text-sm text-mist-600">Last {period} days, by item value. Shipping is not included and part refunds are not taken off.</p>
      {products.length === 0 ? (
        <p className="notice mt-3">No products sold in the last {period} days. They appear here once an order is paid.</p>
      ) : (
        <ol className="mt-2 divide-y divide-mist-200 text-sm" aria-labelledby="top-products">
          {products.map((product) => (
            <li key={product.id} className="py-3">
              <div className="flex justify-between gap-3 font-semibold">
                <span className="min-w-0 break-words">{product.name}</span>
                <span className="shrink-0">{rupees(product.revenue)}</span>
              </div>
              <p className="text-mist-600">{product.kg.toLocaleString("en-IN")} kg sold</p>
              <div
                className="mt-1 h-2 min-w-0.5 rounded-r bg-ruby-700"
                style={{ width: `${(product.revenue / best) * 100}%` }}
                aria-hidden="true"
              />
            </li>
          ))}
        </ol>
      )}
      {otherProducts > 0 && (
        <p className="mt-2 text-sm text-mist-600">
          {otherProducts} other {otherProducts === 1 ? "product" : "products"} also sold.
        </p>
      )}
    </section>
  );
}
