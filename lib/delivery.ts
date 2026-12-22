import { BOX_SIZES_KG } from "./boxes";

/**
 * Where we deliver and what the buyer pays. Change areas and prices here only:
 * checkout, the payment API and the shipping page all read this list.
 * A farther area gets its own entry with its own price.
 */
export const DELIVERY_ZONES = [
  {
    areas: "Himachal Pradesh, Chandigarh, Punjab, Haryana and Delhi NCR",
    // The first digits of the pincode. 201 is Noida and Ghaziabad.
    pincodeStarts: ["11", "12", "13", "14", "15", "16", "17", "201"],
    chargePer5Kg: 200,
  },
];

export const DELIVERY_AREAS = DELIVERY_ZONES.map((zone) => zone.areas).join("; ");

/** Delivery charge in rupees, or null when we do not deliver to this pincode. */
export function deliveryCharge(pincode: string, quantityKg: number): number | null {
  if (!/^[0-9]{6}$/.test(pincode)) return null;
  const zone = DELIVERY_ZONES.find((z) => z.pincodeStarts.some((start) => pincode.startsWith(start)));
  return zone ? (quantityKg / BOX_SIZES_KG[0]) * zone.chargePer5Kg : null;
}
