"use client";

import { Heart } from "lucide-react";
import { toggleFavourite, useFavourites } from "./useFavourites";

export const favouriteButtonId = (slug: string) => `save-${slug}`;

export default function FavouriteButton({
  slug,
  name,
  onPress,
}: {
  slug: string;
  name: string;
  onPress?: (button: HTMLButtonElement) => void;
}) {
  const saved = useFavourites().includes(slug);

  return (
    <button
      id={favouriteButtonId(slug)}
      type="button"
      // The name stays the same: aria-pressed says whether it is saved.
      aria-label={`Save ${name}`}
      aria-pressed={saved}
      onClick={(event) => {
        onPress?.(event.currentTarget);
        toggleFavourite(slug);
      }}
      className="btn-outline shrink-0 !px-4 aria-pressed:border-ruby-700 aria-pressed:bg-ruby-50 aria-pressed:text-ruby-800"
    >
      <Heart className={`h-4 w-4 ${saved ? "fill-current" : ""}`} aria-hidden />
      {saved ? "Saved" : "Save"}
    </button>
  );
}
