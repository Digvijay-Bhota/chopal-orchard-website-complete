import { Instagram } from "lucide-react";

export default function SocialFeed() {
  return (
    <section id="contact" className="py-20 px-6 md:px-12 bg-mist-100 text-center">
      <h2 className="font-serif text-3xl md:text-4xl font-bold text-mist-900 mb-6">
        Follow Our Harvest
      </h2>
      <a
        href="https://www.instagram.com/__digvijay__007/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ruby-700 hover:bg-ruby-600 text-white font-semibold text-sm"
      >
        <Instagram className="w-4 h-4" /> Instagram
      </a>
    </section>
  );
}
