/** The number without spaces and punctuation, or null if it holds anything else. */
function plainNumber(phone: string) {
  const plain = phone.trim().replace(/[\s().-]/g, "");
  return /^\+?\d+$/.test(plain) ? plain : null;
}

export const telHref = (phone: string) => `tel:${plainNumber(phone) ?? encodeURIComponent(phone.trim())}`;

/** The number as wa.me wants it, or null when it is not clear which number is meant. */
export function whatsappNumber(phone: string) {
  const plain = plainNumber(phone);
  if (!plain) return null;
  const international = plain.startsWith("+");
  const digits = international ? plain.slice(1) : plain;
  if (international && !digits.startsWith("91")) {
    return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
  }
  // Indian mobile numbers are 10 digits starting 6 to 9.
  const local = digits.match(international ? /^91([6-9]\d{9})$/ : /^(?:0|91)?([6-9]\d{9})$/);
  return local ? `91${local[1]}` : null;
}

export function whatsappHref(phone: string, message: string) {
  const number = whatsappNumber(phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null;
}
