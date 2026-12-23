/**
 * Our own photos from Chopal (December 2026), resized and compressed into public/photos.
 * The repo is public: export copies without camera metadata, which can hold the GPS position.
 */
const photo = (name: string, height: number, sizes: string, alt: string, widths = [480, 800, 1280]) => ({
  src: `/photos/${name}-800.webp`,
  srcSet: widths.map((width) => `/photos/${name}-${width}.webp ${width}w`).join(", "),
  sizes,
  width: 1280,
  height,
  alt,
});

const HALF = "(min-width: 768px) 560px, calc(100vw - 2rem)";
const THIRD = "(min-width: 768px) 320px, calc(100vw - 2rem)";

export const ORCHARD_PHOTOS = {
  hero: photo("village-view", 591, "100vw", "Village homes in front of the mountains around Chopal", [480, 800, 1280, 1920]),
  trees: photo("apple-trees", 960, THIRD, "Apple trees on a hillside in Chopal, bare for winter"),
  valley: photo("orchard-valley", 853, THIRD, "An orchard slope above the valley in evening sun"),
  house: photo("village-house", 853, THIRD, "A slate-roofed house behind a stack of dry grass"),
  courtyard: photo("courtyard", 591, HALF, "The courtyard of a blue wooden house with a slate roof"),
};
