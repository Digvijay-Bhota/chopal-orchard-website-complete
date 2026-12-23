/** Removes personal data from old email log rows. The rows stay: their ids stop an email going twice. */

import { createHash, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

/** The privacy page says this number too. */
export const EMAIL_KEPT_DAYS = 90;

type Db = Pick<PrismaClient, "notificationLog">;

/**
 * An empty body marks a row as done. The subject goes too: it is only shown for rows that can be sent
 * again, and older rows may hold typed text. `error` holds only our own reasons, so it stays.
 */
async function blankOldEmails(db: Db, now: Date) {
  const { count } = await db.notificationLog.updateMany({
    where: { createdAt: { lt: new Date(now.getTime() - EMAIL_KEPT_DAYS * 24 * 60 * 60 * 1000) }, body: { not: "" } },
    data: { recipient: "", subject: null, body: "" },
  });
  return count;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

type CronCall = { authorization: string | null; secret: string | undefined; now?: () => Date };

/** The daily cron's answer. Refuses everyone when no secret is set. */
export async function runEmailCleanUp(db: Db, { authorization, secret, now = () => new Date() }: CronCall) {
  if (!secret?.trim()) {
    console.error("[EMAIL_CLEAN_UP_REFUSED] CRON_SECRET is not set");
    return { status: 503, body: { error: "Not set up." } };
  }
  // Hashes are compared, so any length takes the same time.
  if (!timingSafeEqual(digest(authorization ?? ""), digest(`Bearer ${secret}`))) {
    return { status: 401, body: { error: "Unauthorized" } };
  }
  try {
    return { status: 200, body: { blanked: await blankOldEmails(db, now()) } };
  } catch (error) {
    // Only the kind of error: a database message can repeat what is in a row.
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    console.error("[EMAIL_CLEAN_UP_FAILED]", name, code);
    return { status: 500, body: { error: "Clean-up failed." } };
  }
}
