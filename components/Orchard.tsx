import { ORCHARD_PHOTOS } from "@/components/OrchardPhoto";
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
            <Photo {...ORCHARD_PHOTOS.trees} loading="lazy" className="aspect-[4/3] w-full rounded-2xl object-cover" />
            <figcaption className="mt-2 text-xs text-mist-600">Our photos, taken in Chopal in winter.</figcaption>
          </figure>
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Photo {...ORCHARD_PHOTOS.valley} loading="lazy" className="aspect-[3/2] w-full rounded-2xl object-cover" />
            <Photo {...ORCHARD_PHOTOS.house} loading="lazy" className="aspect-[3/2] w-full rounded-2xl object-cover" />
          </div>
          <Weather />
        </div>
        <TraceabilityLookup />
      </div>
    </section>
  );
}
