import { AppleVariety } from "@prisma/client";
import { z } from "zod";
import { SLUG } from "./slug";

const optionalDate = z
  .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}/)])
  .nullish()
  .transform((v) => (v === undefined ? undefined : v ? new Date(v) : null));

export const productInput = z.object({
  slug: z.string().trim().regex(SLUG, "Slug: lowercase letters, numbers and dashes"),
  name: z.string().trim().min(1, "Name is required").max(100),
  variety: z.enum(AppleVariety),
  tagline: z.string().trim().min(1, "Tagline is required").max(200),
  description: z.string().trim().min(1, "Description is required").max(5000),
  shortDesc: z.string().trim().min(1, "Short description is required").max(500),
  pricePerKg: z.number().positive("Price must be above 0").max(100000),
  stockKg: z.number().min(0, "Stock cannot be negative").max(1000000),
  isAvailable: z.boolean().optional(),
  isPreOrder: z.boolean().optional(),
  // Not z.url(): it trims the link first, so one with a space in front would be let in.
  images: z
    .array(
      z
        .string()
        .refine((link) => URL.canParse(link), "Invalid url")
        .startsWith("https://", "Image link must start with https://")
    )
    .optional(),
  harvestStart: optionalDate,
  harvestEnd: optionalDate,
  preOrderOpens: optionalDate,
  preOrderCloses: optionalDate,
});

/** An edit. Stock is left out: orders change it, so it is only ever adjusted. */
export const productChanges = productInput.omit({ stockKg: true }).partial();
