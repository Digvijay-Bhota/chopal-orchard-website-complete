/** The only shape a product slug may have. */
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Royal Apple (Grade A)" becomes "royal-apple-grade-a". */
export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
