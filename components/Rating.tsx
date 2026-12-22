/** The database does not limit a stored rating, and repeat() throws below zero. */
export const starCount = (value: number) => Math.min(5, Math.max(0, value));

/** Stars for the eye, and the same in words. */
export default function Rating({ value }: { value: number }) {
  const stars = starCount(value);
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-mist-800">
      <span aria-hidden="true" className="tracking-wider text-amber-600">
        {"★".repeat(stars)}
        <span className="text-mist-300">{"★".repeat(5 - stars)}</span>
      </span>
      <span>{value} out of 5</span>
    </p>
  );
}
