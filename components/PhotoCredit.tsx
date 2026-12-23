import { LICENCES, type Commons } from "@/lib/varietyPhotos";

const LINK = "underline underline-offset-2";

/** Who took a Wikimedia photo and under which licence. Show it wherever the photo is shown. */
export default function PhotoCredit({ photo, className = "" }: { photo: Commons; className?: string }) {
  return (
    <p className={`text-xs text-mist-600 ${className}`}>
      Photo:{" "}
      <a className={LINK} href={`https://commons.wikimedia.org/wiki/File:${photo.file}`}>
        {photo.author}
      </a>
      ,{" "}
      <a className={LINK} href={LICENCES[photo.licence]}>
        {photo.licence}
      </a>
    </p>
  );
}
