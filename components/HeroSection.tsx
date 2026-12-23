"use client";

// A client component so that only this page preloads the big photo. From a server component, React
// also preloads it on every page that prefetches the home page.

import Link from "next/link";
import { ORCHARD_PHOTOS } from "@/components/OrchardPhoto";

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-pine-950 text-white">
      {/* Decoration: the dark background stays if the photo cannot load. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {/* The largest thing on screen, so it is fetched first. React adds the preload for it. */}
      <img
        src={ORCHARD_PHOTOS.hero.src}
        srcSet={ORCHARD_PHOTOS.hero.srcSet}
        sizes={ORCHARD_PHOTOS.hero.sizes}
        width={ORCHARD_PHOTOS.hero.width}
        height={ORCHARD_PHOTOS.hero.height}
        fetchPriority="high"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* Dark only behind the words, so the photo keeps its own colours. Phones have text across the width. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/10 md:bg-gradient-to-r md:from-black/65 md:via-black/30 md:to-transparent"
      />
      <div className="wrap relative z-10 pb-16 pt-14 [text-shadow:0_1px_8px_rgb(0_0_0/0.65)] md:pb-28 md:pt-24">
        <p className="eyebrow text-white">Chopal, Shimla, Himachal Pradesh</p>
        <h1 className="max-w-2xl text-4xl leading-tight text-white md:text-6xl">
          Apples from our orchard in Chopal
        </h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-white">
          Choose a 5 kg or 10 kg box, pay online and get it straight from our orchard to your home.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a href="#our-apples" className="btn-primary">
            Buy apples
          </a>
          <Link href="/track" className="btn border-white/40 text-white hover:bg-white/10">
            Track my order
          </Link>
        </div>
      </div>
    </section>
  );
}
