/**
 * Stock to send when an admin saves a product. The form may have been open
 * while orders sold some of it, so an untouched value is left out and the
 * database keeps its current figure.
 */
export function stockChange(entered: unknown, shown: string | number): { stockKg?: number } {
  const next = Number(entered);
  return next === Number(shown) ? {} : { stockKg: next };
}
