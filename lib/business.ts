/** The business's own details, shown only when set and well formed. Read at call time, on the server only. */

import { z } from "zod";

export type BusinessDetails = {
  legalName?: string;
  fssai?: string;
  gstin?: string;
  grievance?: { name: string; email?: string; phone?: string };
};

const name = (value: string) => (value.length <= 200 ? value.replace(/\s+/g, " ") : null);

function fssai(value: string) {
  const digits = value.replace(/\s/g, "");
  return /^\d{14}$/.test(digits) ? digits : null;
}

const GSTIN_CHARACTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th character, worked out from the first 14. */
export function gstinCheckCharacter(first14: string) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARACTERS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARACTERS[(36 - (sum % 36)) % 36];
}

/** State code, PAN, entity number, "Z" and the check character. */
function gstin(value: string) {
  const code = value.toUpperCase();
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(code) && gstinCheckCharacter(code) === code[14] ? code : null;
}

const email = (value: string) => (value.length <= 254 && z.email().safeParse(value).success ? value : null);

function phone(value: string) {
  const digits = value.replace(/\D/g, "").length;
  return /^\+?[\d ()-]+$/.test(value) && digits >= 8 && digits <= 15 ? value : null;
}

/** The trimmed value if it passes `check`. A warning names the variable only, never what is in it. */
function read(variable: string, value: string | undefined, check: (text: string) => string | null) {
  const text = value?.trim();
  if (!text) return undefined;
  const good = check(text);
  if (good === null) console.warn(`[BUSINESS_DETAILS] ${variable} is not valid, so it is not shown.`);
  return good ?? undefined;
}

export function businessDetails(): BusinessDetails {
  const contact = {
    name: read("GRIEVANCE_NAME", process.env.GRIEVANCE_NAME, name),
    email: read("GRIEVANCE_EMAIL", process.env.GRIEVANCE_EMAIL, email),
    phone: read("GRIEVANCE_PHONE", process.env.GRIEVANCE_PHONE, phone),
  };
  return {
    legalName: read("BUSINESS_LEGAL_NAME", process.env.BUSINESS_LEGAL_NAME, name),
    fssai: read("FSSAI_NUMBER", process.env.FSSAI_NUMBER, fssai),
    gstin: read("GSTIN", process.env.GSTIN, gstin),
    // A contact needs a name and a way to reach them.
    grievance: contact.name && (contact.email || contact.phone) ? { ...contact, name: contact.name } : undefined,
  };
}

/** The lines shown in the footer and on the contact page: only those that are set. */
export function businessLines({ legalName, fssai, gstin }: BusinessDetails) {
  return [
    legalName && `Legal name: ${legalName}`,
    fssai && `FSSAI number: ${fssai}`,
    gstin && `GSTIN: ${gstin}`,
  ].filter((line): line is string => !!line);
}
