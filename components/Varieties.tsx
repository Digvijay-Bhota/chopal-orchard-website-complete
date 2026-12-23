import ZoomablePhoto from "@/components/ZoomablePhoto";

/**
 * The apple varieties we grow. For display only: nothing is sold from these cards.
 * The photos are from Wikimedia Commons and show the variety, not our own fruit.
 * Each needs its credit and licence link. A variety with no free photo says so
 * instead of borrowing another variety's photo.
 */

const LICENCES = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY-SA 2.5": "https://creativecommons.org/licenses/by-sa/2.5/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "OGL 2": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/2/",
};

type Commons = {
  path: string; // folder on Wikimedia, from the file's page
  file: string; // file name, URL-encoded
  author: string;
  licence: keyof typeof LICENCES;
  large?: string; // only when the original is narrower than 960px
  fit?: string; // how the photo sits in the card when cropping would cut the apple
};

const thumb = ({ path, file }: Commons, width: 500 | 960) =>
  `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/${width}px-${file}`;

const VARIETIES: { name: string; photo?: Commons }[] = [
  {
    name: "Royal Delicious",
    photo: { path: "f/fc", file: "Red_Delicious_%28204%29.jpg", author: "François Nguyen", licence: "CC BY 2.0" },
  },
  {
    name: "Golden Delicious",
    photo: { path: "0/0f", file: "Golden_Delicious_apples.jpg", author: "Ivar Leidus", licence: "CC BY-SA 4.0" },
  },
  { name: "Chinese Golden" },
  {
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
    name: "Red Chief",
    photo: { path: "5/5a", file: "Red_delicious_red_chief_apple.JPG", author: "Abrahami", licence: "CC BY-SA 2.5" },
  },
  { name: "Super Chief" },
  { name: "Scarlet Spur" },
  {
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
    name: "Jeromine",
    photo: { path: "d/d2", file: "Italy_Jeromine_Apple_Variety_in_Kulgam.jpg", author: "IrbIrb5032", licence: "CC BY-SA 4.0" },
  },
  {
    name: "Fuji",
    photo: { path: "6/67", file: "Apfel-Fuji.jpg", author: "Superbass", licence: "CC BY-SA 4.0", fit: "bg-white object-contain" },
  },
  {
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

const CREDIT_LINK = "underline underline-offset-2";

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
                {photo && (
                  <p className="mt-1 text-xs text-mist-600">
                    Photo:{" "}
                    <a className={CREDIT_LINK} href={`https://commons.wikimedia.org/wiki/File:${photo.file}`}>
                      {photo.author}
                    </a>
                    ,{" "}
                    <a className={CREDIT_LINK} href={LICENCES[photo.licence]}>
                      {photo.licence}
                    </a>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
