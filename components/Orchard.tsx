import { ORCHARD_PHOTOS } from "@/components/OrchardPhoto";
import TraceabilityLookup from "@/components/TraceabilityLookup";
import Weather from "@/components/Weather";
import ZoomablePhoto from "@/components/ZoomablePhoto";

export default function Orchard() {
  const { trees, valley, house } = ORCHARD_PHOTOS;
  return (
    <section id="orchard" className="section bg-pine-50">
      <div className="wrap">
        <div className="grid items-start gap-8 md:grid-cols-2">
          <div>
            <p className="eyebrow">The orchard</p>
            <h2 className="section-title">Grown in Chopal</h2>
            <p className="lead">
              Our orchard is in Chopal, in the Shimla district of Himachal Pradesh.
            </p>
            <p className="my-3 leading-relaxed text-mist-700">
              It is a family orchard, grown by an experienced apple farmer, with hail nets to protect the fruit.
            </p>
            <Weather />
          </div>
          <TraceabilityLookup />
        </div>
        <figure className="mt-8">
          <div className="grid gap-4 md:grid-cols-3">
            {[trees, valley, house].map((photo) => (
              <ZoomablePhoto
                key={photo.src}
                {...photo}
                large={photo.src.replace("-800.webp", "-1280.webp")}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
            ))}
          </div>
          <figcaption className="mt-2 text-xs text-mist-600">
            Our photos, taken in Chopal in winter. Tap a photo to see it larger.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
