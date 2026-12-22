import Link from "next/link";
import type { Dashboard } from "@/lib/dashboard";

/** Available products that are running out, lowest first. */
export default function LowStock({ products, limitKg }: { products: Dashboard["lowStock"]; limitKg: number }) {
  return (
    <section className="card" aria-labelledby="stock">
      <h2 id="stock" className="text-lg">Low stock</h2>
      {products.length === 0 ? (
        <p className="notice mt-3">Nothing is running low. No available product is below {limitKg} kg.</p>
      ) : (
        <>
          <p className="text-sm text-mist-600">Available products below {limitKg} kg.</p>
          <ul className="mt-2 divide-y divide-mist-200 text-sm">
            {products.map((product) => (
              <li key={product.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <span className="min-w-0 break-words">{product.name}</span>
                <span className="ml-auto flex shrink-0 items-center gap-2">
                  <span className={`badge ${product.soldOut ? "bg-ruby-100 text-ruby-900" : "bg-amber-50 text-amber-900"}`}>
                    {product.soldOut ? "Sold out" : "Low"}
                  </span>
                  <span className="font-semibold">{product.stockKg} kg left</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href="/admin/products" className="btn-outline mt-3 w-full">
        Manage products
      </Link>
    </section>
  );
}
