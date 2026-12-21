type DateLike = Date | string | null | undefined;

export interface SeasonFields {
  isPreOrder: boolean;
  preOrderOpens?: DateLike;
  preOrderCloses?: DateLike;
  harvestStart?: DateLike;
  harvestEnd?: DateLike;
}

const DAY = 24 * 60 * 60 * 1000;
const time = (value: DateLike) => (value ? new Date(value).getTime() : null);

/**
 * Whether a product can be ordered now. End dates include the whole day.
 * A product with no harvest dates is treated as open.
 */
export function seasonState(product: SeasonFields, now: Date = new Date()): "open" | "preorder" | "closed" {
  const at = now.getTime();

  if (product.isPreOrder) {
    const opens = time(product.preOrderOpens);
    const closes = time(product.preOrderCloses);
    if (opens !== null && at < opens) return "closed";
    if (closes === null || at < closes + DAY) return "preorder";
  }

  const start = time(product.harvestStart);
  const end = time(product.harvestEnd);
  if (start !== null && at < start) return "closed";
  if (end !== null && at >= end + DAY) return "closed";
  return "open";
}
