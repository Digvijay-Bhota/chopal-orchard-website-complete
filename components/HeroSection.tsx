import Link from "next/link";

/** Drawn hills, not a photograph: real orchard photos are still needed. */
function Hills() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 240"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-28 w-full md:h-44"
    >
      <path className="fill-pine-900" d="M0 140 260 40l220 110 250-120 300 130 190-80 220 70v90H0Z" />
      <path className="fill-pine-800" d="M0 200 210 120l260 80 280-90 290 100 210-60 190 50v40H0Z" />
      <path className="fill-mist-50" d="M0 240v-18l360-26 380 30 400-34 300 30v18Z" />
    </svg>
  );
}

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-pine-950 text-white">
      <div className="wrap relative z-10 pb-36 pt-14 md:pb-56 md:pt-24">
        <p className="eyebrow text-pine-200">Chopal, Shimla, Himachal Pradesh</p>
        <h1 className="max-w-2xl text-4xl leading-tight text-white md:text-6xl">
          Apples from our orchard in Chopal
        </h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-pine-100">
          Choose a 5 kg or 10 kg box, pay online and get it delivered to your address.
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
      <Hills />
    </section>
  );
}
