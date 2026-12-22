import { ORCHARD_PHOTOS, PhotoCredit } from "@/components/OrchardPhoto";
import Photo from "@/components/Photo";
import TraceabilityLookup from "@/components/TraceabilityLookup";
import Weather from "@/components/Weather";

export default function Orchard() {
  return (
    <section id="orchard" className="section bg-pine-50">
      <div className="wrap grid items-start gap-8 md:grid-cols-2">
        <div>
          <p className="eyebrow">The orchard</p>
          <h2 className="section-title">Grown in Chopal</h2>
          <p className="lead">
            Our orchard is in Chopal, in the Shimla district of Himachal Pradesh.
          </p>
          <p className="mt-3 leading-relaxed text-mist-700">
            It is a family orchard, grown by an experienced apple farmer, with hail nets to protect the fruit.
          </p>
          <figure className="my-4">
            <Photo
              src={ORCHARD_PHOTOS.tree.src}
              srcSet={ORCHARD_PHOTOS.tree.srcSet}
              sizes={ORCHARD_PHOTOS.tree.sizes}
              width={ORCHARD_PHOTOS.tree.width}
              height={ORCHARD_PHOTOS.tree.height}
              alt={ORCHARD_PHOTOS.tree.alt}
              loading="lazy"
              className="aspect-[4/3] w-full rounded-2xl object-cover"
            />
            <figcaption>
              <PhotoCredit photo={ORCHARD_PHOTOS.tree} className="mt-2 text-mist-600" />
            </figcaption>
          </figure>
          <Weather />
        </div>
        <TraceabilityLookup />
      </div>
    </section>
  );
}
