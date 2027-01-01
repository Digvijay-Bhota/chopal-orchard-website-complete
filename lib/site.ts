/** Shop contact details used across the site. */
export const WHATSAPP_NUMBER = "917626998813";

export const PHONE_DISPLAY = "+91 76269 98813";
export const ADDRESS = {
  street: "Village Pabas, Post Office Dewat, Tehsil Chopal",
  region: "Himachal Pradesh",
  postalCode: "171211",
};
export const ORCHARD_ADDRESS = `${ADDRESS.street}, District Shimla, ${ADDRESS.region} ${ADDRESS.postalCode}`;

export function whatsappLink(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export const SITE_URL = "https://chopal.pahadiroots.com.de";
export const SITE_NAME = "Chopal Apple Orchard";

export const productPath = (slug: string) => `/apples/${slug}`;

export const NAV_LINKS = [
  { href: "/#our-apples", label: "Apples" },
  { href: "/#how-it-works", label: "Delivery" },
  { href: "/#orchard", label: "Orchard" },
  { href: "/#visit-us", label: "Visit" },
  { href: "/#b2b", label: "Wholesale" },
  { href: "/track", label: "Track my order" },
];

export const SOCIAL_LINKS = [
  { name: "Instagram", url: "https://www.instagram.com/__digvijay__007/" },
  { name: "LinkedIn", url: "https://www.linkedin.com/in/digvijay-bhota" },
  { name: "X", url: "https://x.com/BhotaDigvijay" },
];
