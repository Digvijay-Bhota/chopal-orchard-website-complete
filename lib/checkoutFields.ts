/** Delivery fields and their checks. The server checks the same rules again. */
export const CHECKOUT_FIELDS = [
  { name: "guestName", label: "Full name", type: "text", autoComplete: "name" },
  { name: "guestPhone", label: "Phone", type: "tel", autoComplete: "tel" },
  { name: "guestEmail", label: "Email", type: "email", autoComplete: "email" },
  { name: "shippingAddress", label: "Address", type: "text", autoComplete: "street-address" },
  { name: "shippingCity", label: "City", type: "text", autoComplete: "address-level2" },
  { name: "shippingState", label: "State", type: "text", autoComplete: "address-level1" },
  { name: "shippingPincode", label: "Pincode (6 digits)", type: "text", autoComplete: "postal-code" },
] as const;

export type Details = Record<(typeof CHECKOUT_FIELDS)[number]["name"], string>;
export type DetailErrors = Partial<Details>;

export const EMPTY_DETAILS = Object.fromEntries(CHECKOUT_FIELDS.map((f) => [f.name, ""])) as Details;

const MISSING: Details = {
  guestName: "Enter your name.",
  guestPhone: "Enter your phone number.",
  guestEmail: "Enter your email address.",
  shippingAddress: "Enter your address.",
  shippingCity: "Enter your city.",
  shippingState: "Enter your state.",
  shippingPincode: "Enter your pincode.",
};

export function validateDetails(details: Details): DetailErrors {
  const errors: DetailErrors = {};
  for (const { name } of CHECKOUT_FIELDS) {
    if (!details[name].trim()) errors[name] = MISSING[name];
  }
  const email = details.guestEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.guestEmail = "Enter an email like name@example.com.";
  }
  const phone = details.guestPhone.trim();
  if (phone && !/^\+?[0-9 -]{10,15}$/.test(phone)) {
    errors.guestPhone = "Enter a phone number with at least 10 digits.";
  }
  const pincode = details.shippingPincode.trim();
  if (pincode && !/^[0-9]{6}$/.test(pincode)) errors.shippingPincode = "Enter a 6 digit pincode.";
  return errors;
}
