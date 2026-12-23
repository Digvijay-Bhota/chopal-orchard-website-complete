import PhotoCredit from "@/components/PhotoCredit";
import ZoomablePhoto from "@/components/ZoomablePhoto";
import { thumb, VARIETIES } from "@/lib/varietyPhotos";

/** The variety cards. For display only: ordering happens in the shop. */

export default function Varieties() {
  return (
    <section id="varieties" className="section">
      <div className="wrap">
        <p className="eyebrow">Our apples</p>
        <h2 className="section-title">Varieties we grow</h2>
        <p className="lead">
          These photos show what each variety looks like. They are not photos of our own fruit. Tap one to see it
          larger.
        </p>
        <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {VARIETIES.map(({ name, photo }) => (
            <li key={name} className="overflow-hidden rounded-2xl border border-mist-200 bg-white shadow-sm">
              {photo ? (
                <ZoomablePhoto
                  src={thumb(photo, 500)}
                  large={photo.large ?? thumb(photo, 960)}
                  alt={`${name} apples`}
                  loading="lazy"
                  className={`aspect-[4/3] w-full ${photo.fit ?? "object-cover"}`}
                />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-pine-50 px-3 text-center text-sm text-pine-800">
                  Our own photo comes at harvest
                </div>
              )}
              <div className="p-3">
                <h3 className="font-semibold text-mist-900">{name}</h3>
                {photo && <PhotoCredit photo={photo} className="mt-1" />}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
