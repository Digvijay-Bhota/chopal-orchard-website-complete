/** Shop contact details used across the site. */
export const WHATSAPP_NUMBER = "917626998813";

export function whatsappLink(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
