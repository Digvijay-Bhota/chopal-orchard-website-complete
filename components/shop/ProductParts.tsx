/** Pieces shared by the shop cards and the product page. */

import { MessageCircle } from "lucide-react";
import Photo from "@/components/Photo";
import PhotoCredit from "@/components/PhotoCredit";
import { BOX_SIZES_KG, boxPrice } from "@/lib/boxes";
import { sizedImage } from "@/lib/image";
import { whatsappLink } from "@/lib/site";
import { thumb, varietyPhoto } from "@/lib/varietyPhotos";
import { day, orderStatus, rupees, type Product } from "./types";

export function ProductPhoto({ product, eager }: { product: Product; eager?: boolean }) {
  const image = product.images[0];
  const reference = image ? undefined : varietyPhoto(product.variety);
  if (reference) {
    return (
      <Photo
        src={thumb(reference, 500)}
        srcSet={`${thumb(reference, 500)} 500w, ${reference.large ?? thumb(reference, 960)} 960w`}
        sizes="(min-width: 768px) 480px, 100vw"
        width={800}
        height={600}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        alt={`${reference.standIn ?? product.name} apples`}
        className={`aspect-[4/3] h-auto w-full ${reference.fit ?? "object-cover"}`}
      />
    );
  }
  if (!image) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center bg-mist-100 text-sm text-mist-600">
        Photo coming soon
      </div>
    );
  }
  return (
    <Photo
      src={sizedImage(image, 800)}
      srcSet={`${sizedImage(image, 400)} 400w, ${sizedImage(image, 800)} 800w`}
      sizes="(min-width: 768px) 480px, 100vw"
      width={800}
      height={600}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      alt={product.name}
      className="aspect-[4/3] h-auto w-full object-cover"
    />
  );
}

/** Goes under ProductPhoto, outside any link to the product: it has links of its own. */
export function ReferencePhotoNote({ product }: { product: Product }) {
  const reference = product.images[0] ? undefined : varietyPhoto(product.variety);
  if (!reference) return null;
  return (
    <div className="px-3 pt-2">
      <p className="text-xs text-mist-600">
        {reference.standIn
          ? `Photo shows ${reference.standIn}, not ${product.name}, and not our own fruit.`
          : "Shows the variety, not our own fruit."}
      </p>
      <PhotoCredit photo={reference} />
    </div>
  );
}

export function StatusBadge({ product }: { product: Product }) {
  const status = orderStatus(product);
  return <p className={`badge ${status.canOrder ? "bg-pine-100 text-pine-900" : ""}`}>{status.label}</p>;
}

export function HarvestDates({ product }: { product: Product }) {
  if (!product.harvestStart || !product.harvestEnd) return null;
  return (
    <p className="mt-2 text-sm text-mist-600">
      Harvest: {day(product.harvestStart)} to {day(product.harvestEnd)}
    </p>
  );
}

export function PricePerKg({ product }: { product: Product }) {
  return (
    <p className="mt-3 text-2xl font-bold">
      {rupees(product.pricePerKg)} <span className="text-sm font-normal text-mist-600">per kg</span>
      {product.comparePrice !== null && product.comparePrice > product.pricePerKg && (
        <s className="ml-2 text-sm font-normal text-mist-500">{rupees(product.comparePrice)}</s>
      )}
    </p>
  );
}

export function AskOnWhatsApp({ text, className = "" }: { text: string; className?: string }) {
  return (
    <a className={`btn-whatsapp ${className}`} href={whatsappLink(text)} target="_blank" rel="noopener noreferrer">
      <MessageCircle className="h-4 w-4" aria-hidden /> Ask on WhatsApp
    </a>
  );
}

/** The box size buttons, or a way to ask when the apple cannot be ordered. */
export function OrderActions({ product, onChoose }: { product: Product; onChoose: (boxKg: number) => void }) {
  if (!orderStatus(product).canOrder) {
    return <AskOnWhatsApp className="mt-4 w-full" text={`Hi! When can I order ${product.name} apples?`} />;
  }
  return (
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
          <span className="text-xs font-normal">{rupees(boxPrice(product.pricePerKg, kg))}</span>
        </button>
      ))}
    </div>
  );
}
