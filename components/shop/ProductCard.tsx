"use client";

import { MessageCircle } from "lucide-react";
import { BOX_SIZES_KG } from "@/lib/boxes";
import { sizedImage } from "@/lib/image";
import { whatsappLink } from "@/lib/site";
import { day, orderStatus, rupees, type Product } from "./types";

export default function ProductCard({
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
    <article className={`card overflow-hidden !p-0 ${selected ? "ring-2 ring-ruby-700" : ""}`}>
      {product.images[0] ? (
        <img
          src={sizedImage(product.images[0], 800)}
          srcSet={`${sizedImage(product.images[0], 400)} 400w, ${sizedImage(product.images[0], 800)} 800w`}
          sizes="(min-width: 768px) 480px, 100vw"
          width={800}
          height={600}
          loading="lazy"
          decoding="async"
          alt={product.name}
          className="aspect-[4/3] h-auto w-full object-cover"
        />
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-mist-100 text-sm text-mist-600">
          Photo coming soon
        </div>
      )}
      <div className="p-5">
        <p className={`badge ${status.canOrder ? "bg-pine-100 text-pine-900" : ""}`}>{status.label}</p>
        <h3 className="mt-3 text-xl">{product.name}</h3>
        <p className="text-sm font-semibold text-mist-700">{product.tagline}</p>
        <p className="mt-2 text-sm leading-relaxed text-mist-600">{product.description}</p>
        {product.harvestStart && product.harvestEnd && (
          <p className="mt-2 text-sm text-mist-600">
            Harvest: {day(product.harvestStart)} to {day(product.harvestEnd)}
          </p>
        )}
        <p className="mt-3 text-2xl font-bold">
          {rupees(product.pricePerKg)} <span className="text-sm font-normal text-mist-600">per kg</span>
          {product.comparePrice && (
            <s className="ml-2 text-sm font-normal text-mist-500">{rupees(product.comparePrice)}</s>
          )}
        </p>

        {status.canOrder ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {BOX_SIZES_KG.map((kg) => (
              <button
                key={kg}
                type="button"
                disabled={product.stockKg < kg}
                onClick={() => onChoose(kg)}
                className="btn-primary flex-col !gap-0 !rounded-2xl !px-3"
              >
                {kg} kg box
                <span className="text-xs font-normal">{rupees(product.pricePerKg * kg)}</span>
              </button>
            ))}
          </div>
        ) : (
          <a
            href={whatsappLink(`Hi! When can I order ${product.name} apples?`)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-whatsapp mt-4 w-full"
          >
            <MessageCircle className="h-4 w-4" aria-hidden /> Ask on WhatsApp
          </a>
        )}
      </div>
    </article>
  );
}
