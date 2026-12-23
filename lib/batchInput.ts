import { z } from "zod";
import { ChangeError } from "./adminRecords";
import { indiaDate } from "./dashboard";

/** The only codes the public "Trace your box" lookup searches for. */
export const BATCH_CODE = /^[A-Z0-9-]{3,40}$/;
export const normalizeBatchCode = (code: string) => code.trim().toUpperCase();

const text = (label: string, max = 100) => {
  const required = `${label} is required`;
  return z
    .string({ error: required })
    .trim()
    .min(1, required)
    .max(max, `${label} is too long`);
};

/** "YYYY-MM-DD", stored as UTC midnight. */
const date = (label: string) =>
  text(label).transform((value, ctx) => {
    const day = new Date(`${value}T00:00:00Z`);
    // Round trip, because dates such as 31 February would otherwise roll over.
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value)) {
      return day;
    }
    ctx.addIssue({ code: "custom", message: `${label} is not a real date` });
    return z.NEVER;
  });

const wholeNumber = (label: string, min: number, max: number) => {
  const message = `${label} must be a whole number from ${min} to ${max}`;
  return z
    .number({ error: (issue) => (issue.input === undefined ? `${label} is required` : message) })
    .int(message)
    .min(min, message)
    .max(max, message);
};

const names = z
  .string()
  .max(1000, "Picked by is too long")
  .transform((value) => value.split(",").map((name) => name.trim()).filter(Boolean));

const batchInput = z.object(
  {
    batchCode: text("Batch code")
      .transform(normalizeBatchCode)
      .refine((code) => BATCH_CODE.test(code), "Batch code: 3 to 40 letters, numbers or dashes, with no spaces"),
    productId: text("Product"),
    harvestDate: date("Harvest date"),
    treeBlock: text("Tree block"),
    farmerName: text("Farmer name"),
    altitudeMeters: wholeNumber("Altitude", 1, 9000),
    packedDate: date("Packed date"),
    packedBy: text("Packed by"),
    // Optional. A field that is not sent keeps its saved value.
    farmerNotes: z
      .string()
      .trim()
      .max(2000, "Farmer notes are too long")
      .transform((value) => value || null)
      .optional(),
    pickedBy: names.optional(),
    coldStorageDays: wholeNumber("Cold storage days", 0, 3650).optional(),
    // Not z.url(): it trims the link first, so one with a space in front would be let in.
    images: z
      .array(
        z
          .string()
          .refine((link) => URL.canParse(link), "Photo link is not a link")
          .startsWith("https://", "Photo link must start with https://")
      )
      .max(20)
      .optional(),
    isVerified: z.boolean().optional(),
  },
  { error: "Invalid batch details" }
);

/** Checks the form. A refusal names the field to fix. */
export function parseBatch(body: unknown, now: Date) {
  const parsed = batchInput.safeParse(body);
  if (!parsed.success) {
    const { message, path } = parsed.error.issues[0];
    throw new ChangeError(message, 400, path.length ? String(path[0]) : undefined);
  }
  const batch = parsed.data;
  if (batch.harvestDate.toISOString().slice(0, 10) > indiaDate(now)) {
    throw new ChangeError("Harvest date cannot be in the future", 400, "harvestDate");
  }
  if (batch.packedDate < batch.harvestDate) {
    throw new ChangeError("Packed date cannot be before the harvest date", 400, "packedDate");
  }
  return batch;
}
