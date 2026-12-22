/**
 * Freely licensed photos of orchards in Himachal Pradesh, from Wikimedia Commons.
 * The licences require the credit. Replace them with our own photos when we have them.
 */
export const ORCHARD_PHOTOS = {
  hero: {
    src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Apple_orchards_in_Kotgarh_%2821487239943%29.jpg/1280px-Apple_orchards_in_Kotgarh_%2821487239943%29.jpg",
    alt: "Red apples on the branches of an orchard in Kotgarh",
    credit: "Orchard in Kotgarh, Shimla district. Photo: Ashish Gupta",
    source: "https://commons.wikimedia.org/wiki/File:Apple_orchards_in_Kotgarh_(21487239943).jpg",
    license: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
  },
  tree: {
    src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Apple_tree_loaded.jpg/1280px-Apple_tree_loaded.jpg",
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
      {", "}
      <a className="underline" href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">
        {photo.license}
      </a>
    </p>
  );
}
