/**
 * The apple varieties we grow, with a free photo of each where one exists.
 * The photos are from Wikimedia Commons and show the variety, not our own fruit.
 * Wherever one is shown, its credit and licence link must be shown with it.
 * A variety with no free photo of its own borrows a similar apple's, marked with
 * `standIn`. Wherever it is shown, the page must say which apple it really is.
 * `key` is the variety as stored on a product.
 */

export const LICENCES = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY-SA 2.5": "https://creativecommons.org/licenses/by-sa/2.5/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "OGL 2": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/2/",
};

export type Commons = {
  path: string; // folder on Wikimedia, from the file's page
  file: string; // file name, URL-encoded
  author: string;
  licence: keyof typeof LICENCES;
  large?: string; // only when the original is narrower than 960px
  fit?: string; // how the photo sits in the card when cropping would cut the apple
  standIn?: string; // the apple really shown, when it is not this variety
};

export const thumb = ({ path, file }: Commons, width: 500 | 960) =>
  `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/${width}px-${file}`;

const VARIETY_LIST: { key: string; name: string; photo?: Commons }[] = [
  {
    key: "ROYAL_DELICIOUS",
    name: "Royal Delicious",
    photo: { path: "f/fc", file: "Red_Delicious_%28204%29.jpg", author: "François Nguyen", licence: "CC BY 2.0" },
  },
  {
    key: "GOLDEN_DELICIOUS",
    name: "Golden Delicious",
    photo: { path: "0/0f", file: "Golden_Delicious_apples.jpg", author: "Ivar Leidus", licence: "CC BY-SA 4.0" },
  },
  { key: "CHINESE_GOLDEN", name: "Chinese Golden" },
  {
    key: "GALA",
    name: "Gala",
    photo: {
      path: "4/4c",
      file: "Royal_Gala_apples_-_whole_and_halved.jpg",
      author: "Ivar Leidus",
      licence: "CC BY-SA 4.0",
      fit: "bg-black object-contain",
    },
  },
  {
    key: "RED_CHIEF",
    name: "Red Chief",
    photo: { path: "5/5a", file: "Red_delicious_red_chief_apple.JPG", author: "Abrahami", licence: "CC BY-SA 2.5" },
  },
  { key: "SUPER_CHIEF", name: "Super Chief" },
  { key: "SCARLET_SPUR", name: "Scarlet Spur" },
  {
    key: "OREGON_SPUR",
    name: "Oregon Spur",
    photo: {
      path: "4/46",
      file: "Cross_section_of_Oregon_Spur%2C_National_Fruit_Collection_%28acc._1982-188%29.jpg",
      author: "National Fruit Collection",
      licence: "OGL 2",
      large:
        "https://upload.wikimedia.org/wikipedia/commons/4/46/Cross_section_of_Oregon_Spur%2C_National_Fruit_Collection_%28acc._1982-188%29.jpg",
    },
  },
  {
    key: "JEROMINE",
    name: "Jeromine",
    photo: { path: "d/d2", file: "Italy_Jeromine_Apple_Variety_in_Kulgam.jpg", author: "IrbIrb5032", licence: "CC BY-SA 4.0" },
  },
  {
    key: "FUJI",
    name: "Fuji",
    photo: { path: "6/67", file: "Apfel-Fuji.jpg", author: "Superbass", licence: "CC BY-SA 4.0", fit: "bg-white object-contain" },
  },
  {
    key: "GRANNY_SMITH",
    name: "Granny Smith",
    photo: {
      path: "2/2b",
      file: "Granny_Smith_%28Apfel%29_jm26868.jpg",
      author: "joergens.mi",
      licence: "CC BY-SA 3.0",
      fit: "bg-white object-contain",
    },
  },
];

/** Until there is a photo of these, each borrows the photo of the apple named here. */
const STAND_INS: Record<string, string> = {
  CHINESE_GOLDEN: "GOLDEN_DELICIOUS",
  SUPER_CHIEF: "RED_CHIEF",
  SCARLET_SPUR: "OREGON_SPUR",
};

export const VARIETIES = VARIETY_LIST.map((variety) => {
  const lender = VARIETY_LIST.find((other) => other.key === STAND_INS[variety.key]);
  return variety.photo || !lender?.photo ? variety : { ...variety, photo: { ...lender.photo, standIn: lender.name } };
});

/** The reference photo for a product's variety, if there is one. */
export const varietyPhoto = (key?: string) => VARIETIES.find((variety) => variety.key === key)?.photo;
