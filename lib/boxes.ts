export const BOX_SIZES_KG = [5, 10] as const;
export const MAX_BOXES = 5;

/** What a buyer pays for one box, rounded in paise the same way the payment API does. */
export const boxPrice = (pricePerKg: number, kg: number) => Math.round(Math.round(pricePerKg * 100) * kg) / 100;
