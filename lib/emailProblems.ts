/** Which emails in the notification log need the admin. No server-only imports: the dashboard uses this. */

import { NotificationType } from "@prisma/client";

/** A send still PENDING after this long was cut off, so nobody knows if it went. */
export const STALE_MS = 10 * 60_000;

/** The words in a reason that mean the email may have gone out after all. */
export const MAYBE_SENT = "may have been sent";

/** The log has no column for when a send was tried, so `error` holds it: "attempt <time>", then ": <reason>" if it failed. */
export const attemptMark = (at: Date) => `attempt ${at.toISOString()}`;

export function readAttempt(error: string | null) {
  const [, at, reason] = /^attempt (\S+Z)(?:: (.*))?$/.exec(error ?? "") ?? [];
  return { at: at ? new Date(at) : null, reason: reason ?? null };
}

const staleMark = (now: Date) => attemptMark(new Date(now.getTime() - STALE_MS));

export const isProblem = ({ status, error }: { status: string; error: string | null }, now: Date) =>
  status === "FAILED" || (status === "PENDING" && error !== null && error < staleMark(now));

/** The same rule as a query. The times are all written one way, so they can be compared as text. */
export const problemEmails = (now: Date) => ({
  type: NotificationType.EMAIL,
  OR: [{ status: "FAILED" }, { status: "PENDING", error: { lt: staleMark(now) } }],
});
