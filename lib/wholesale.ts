/** Wholesale enquiry requests. `db` and `now` are passed in so tests can use a fake. */

import { randomInt } from "node:crypto";
import { AppleVariety, BusinessType, PackagingType, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { privateReply } from "./orderProof";
import { WHOLESALE_PAUSED_MESSAGE, wholesalePaused } from "./pause";
import { allow, clientIp } from "./rateLimit";
import { visitDay } from "./visits";

/** An enquiry number that is already taken is picked again, but not for ever. */
const NUMBER_TRIES = 5;

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const enquirySchema = z.object({
  companyName: text(2, 150),
  contactName: text(2, 100),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: text(10, 25),
  designation: z.string().trim().max(100).nullish(),
  businessType: z.enum(BusinessType),
  // The upper limits keep the numbers inside what the database columns hold.
  annualVolumeKg: z.number().positive().max(1_000_000_000),
  targetPrice: z.number().min(0).max(10_000_000).nullish(),
  varieties: z.array(z.enum(AppleVariety)).min(1),
  deliveryCity: text(2, 100),
  deliveryState: text(2, 100),
  deliveryPincode: text(6, 10),
  packagingType: z.enum(PackagingType).default(PackagingType.CARTON_10KG),
  deliveryFrequency: text(1, 50).default("MONTHLY"),
  startDate: z.string().max(10).nullish(),
  contractMonths: z.number().int().min(1).max(120).default(12),
  specialRequirements: z.string().trim().max(2000).nullish(),
});

const MESSAGES: Record<string, string> = {
  companyName: "Enter your company name, up to 150 characters.",
  contactName: "Enter your name, up to 100 characters.",
  email: "Invalid email address",
  phone: "Enter a valid phone number.",
  designation: "Keep your role under 100 characters.",
  businessType: "Choose a business type.",
  annualVolumeKg: "Enter how many kilograms you need in a year.",
  targetPrice: "Enter a valid target price.",
  varieties: "Select at least one variety",
  deliveryCity: "Enter the delivery city.",
  deliveryState: "Enter the delivery state.",
  deliveryPincode: "Enter a valid pincode.",
  packagingType: "Choose a packaging type.",
  deliveryFrequency: "Choose how often you need apples.",
  startDate: "Choose a valid start date.",
  contractMonths: "Enter the number of months, from 1 to 120.",
  specialRequirements: "Keep the note under 2,000 characters.",
};

/** Takes only the fields a visitor may set. Returns a message if one is not usable. */
function readEnquiry(body: unknown, now: Date) {
  const { varieties } = (body ?? {}) as { varieties?: unknown };
  if (Array.isArray(varieties) && varieties.length > Object.keys(AppleVariety).length) {
    return "Choose from the listed varieties";
  }
  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) return MESSAGES[String(parsed.error.issues[0].path[0])] ?? "The request could not be read.";
  const { startDate, designation, targetPrice, specialRequirements, ...rest } = parsed.data;
  const start = startDate ? visitDay(startDate) : now;
  if (!start) return MESSAGES.startDate;
  return {
    ...rest,
    startDate: start,
    designation: designation || null,
    targetPrice: targetPrice || null,
    specialRequirements: specialRequirements || null,
  };
}

/** `onSaved` gets the id of a saved enquiry, so the route can tell the owner. */
export async function submitEnquiry(
  db: Pick<PrismaClient, "b2BInquiry">,
  request: Request,
  onSaved: (id: string) => void = () => {},
  now = new Date()
) {
  // Before anything else: nothing is counted, read or saved while paused.
  if (wholesalePaused()) return privateReply({ error: WHOLESALE_PAUSED_MESSAGE }, 503);
  if (!(await allow(`b2b:${clientIp(request)}`, 5, 10 * 60))) {
    return privateReply({ error: "Too many requests. Please wait a few minutes and try again." }, 429);
  }

  const enquiry = readEnquiry(await request.json().catch(() => null), now);
  if (typeof enquiry === "string") return privateReply({ error: enquiry }, 400);

  for (let attempt = 1; ; attempt++) {
    try {
      const { id, inquiryNumber } = await db.b2BInquiry.create({
        // The cast: without strict mode zod types every field as optional, though the schema requires them.
        data: { ...(enquiry as Required<typeof enquiry>), inquiryNumber: `CHP-B2B-${randomInt(100_000, 1_000_000)}` },
        select: { id: true, inquiryNumber: true },
      });
      onSaved(id);
      return privateReply({ inquiryNumber }, 201);
    } catch (error) {
      // The only unique value that can clash is the number.
      const { name, code } = (error ?? {}) as { name?: string; code?: string };
      if (code === "P2002" && attempt < NUMBER_TRIES) continue;
      // Only the kind of error: a database message can repeat the visitor's details.
      console.error("[B2B_ERROR]", name, code);
      return privateReply({ error: "Failed to process inquiry. Please try again." }, 500);
    }
  }
}
