/**
 * Freely licensed photos of orchards in Himachal Pradesh, from Wikimedia Commons, resized and
 * compressed into public/photos. The licences require the credit, and to say it was changed.
 * Replace them with our own photos when we have them.
 */
const copies = (name: string) => [480, 800, 1280].map((width) => `/photos/${name}-${width}.webp ${width}w`).join(", ");

export const ORCHARD_PHOTOS = {
  hero: {
    src: "/photos/kotgarh-orchard-800.webp",
    srcSet: copies("kotgarh-orchard"),
    sizes: "100vw",
    width: 1280,
    height: 854,
    alt: "Red apples on the branches of an orchard in Kotgarh",
    credit: "Orchard in Kotgarh, Shimla district. Photo: Ashish Gupta",
    source: "https://commons.wikimedia.org/wiki/File:Apple_orchards_in_Kotgarh_(21487239943).jpg",
    license: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
  },
  tree: {
    src: "/photos/apple-tree-800.webp",
    srcSet: copies("apple-tree"),
    sizes: "(min-width: 768px) 480px, calc(100vw - 2rem)",
    width: 1280,
    height: 960,
    alt: "An apple tree full of fruit under a blue sky",
    credit: "Representative photo: Hiteshsamm",
    source: "https://commons.wikimedia.org/wiki/File:Apple_tree_loaded.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
};

export function PhotoCredit({ photo, className = "" }: { photo: (typeof ORCHARD_PHOTOS)["hero"]; className?: string }) {
  return (
    <p className={`text-xs ${className}`}>
      <a className="underline" href={photo.source} target="_blank" rel="noopener noreferrer">
        {photo.credit}
      </a>
      {", resized, "}
      <a className="underline" href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">
        {photo.license}
      </a>
    </p>
  );
}
