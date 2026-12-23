/** Sends email through Resend and records each one in the notification log. `db` and the clock are passed in so tests can use fakes. */

import { createHash } from "node:crypto";
import { NotificationType, type PrismaClient } from "@prisma/client";
import { Resend } from "resend";
import { ChangeError } from "./adminRecords";
import type { Email } from "./email";
import { attemptMark, isProblem, MAYBE_SENT, problemEmails, readAttempt } from "./emailProblems";
import { PAGE_SIZE, parsePage, SearchError } from "./orderSearch";

type Db = Pick<PrismaClient, "notificationLog">;
type Message = Email & { id: string; to: string };
export type SendOptions = { now?: () => Date; timeoutMs?: number };

const SEND_TIMEOUT_MS = 10_000;

/**
 * What each id prefix is, as the admin reads it. An id is the prefix and the thing it is about, so the
 * same email cannot be logged twice. Only these can be sent again.
 */
const EMAIL_KINDS: Record<string, string> = {
  "order-confirmation": "Order confirmation to the buyer",
  "order-shipped": "Shipping update to the buyer",
  "order-delivered": "Delivery confirmation to the buyer",
  "owner-order": "New order alert to you",
  "owner-refund": "Refund needed alert to you",
  "owner-second-payment": "Second payment alert to you",
  "owner-visit": "Visit request alert to you",
  "owner-enquiry": "Wholesale enquiry alert to you",
  "owner-stay": "Farm stay request alert to you",
};

function emailKind(id: string) {
  const [prefix, about] = id.split(":");
  return about && Object.hasOwn(EMAIL_KINDS, prefix) ? EMAIL_KINDS[prefix] : null;
}

const isOwnerAlert = (id: string) => id.startsWith("owner-");

/** Owner alerts go to whoever OWNER_ALERT_EMAIL names when they are sent. */
const ownerAddress = () => process.env.OWNER_ALERT_EMAIL?.trim() ?? "";

/** Only the kind of error: a database message can repeat the whole email. */
function logFailed(id: string, error: unknown) {
  const { name, code } = (error ?? {}) as { name?: string; code?: string };
  console.error("[EMAIL_LOG_FAILED]", id, name, code);
}

/** Why the email did not go, or null if Resend took it. Never holds an address, a key or Resend's own message. */
async function transmit({ id, to, subject, html }: Message, timeoutMs: number) {
  if (!to) return isOwnerAlert(id) ? "OWNER_ALERT_EMAIL is not set" : "There is no address to send it to";
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return "RESEND_API_KEY is not set";

  // Set EMAIL_FROM to an address on a domain verified in Resend. The fallback is
  // Resend's test sender, which cannot deliver to customers.
  const from = process.env.EMAIL_FROM || "Chopal Orchard <onboarding@resend.dev>";
  const payload = { from, to: [to], subject, html };
  // Within 24 hours Resend delivers the same key once, however often it is posted.
  const idempotencyKey = `${id}/${createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16)}`;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await Promise.race([
      new Resend(apiKey).emails.send(payload, { idempotencyKey }),
      new Promise<null>((done) => (timer = setTimeout(done, timeoutMs, null))),
    ]);
    if (!answer) return `No answer in ${timeoutMs / 1000} seconds, so it ${MAYBE_SENT}`;
    if (!answer.error) return null;
    // Resend reports failures in the answer instead of throwing.
    const { name, statusCode } = answer.error;
    // A refusal is certain. No answer, a server error or a send still running are not.
    return statusCode && statusCode >= 400 && statusCode < 500 && statusCode !== 409
      ? `Resend refused it (${name}, ${statusCode})`
      : `No clear answer from Resend (${name}), so it ${MAYBE_SENT}`;
  } catch (error) {
    return `Sending broke off (${(error as Error)?.name}), so it ${MAYBE_SENT}`;
  } finally {
    clearTimeout(timer);
  }
}

/** Sends, then writes how it went to the row, if there is one. */
async function deliver(db: Db, message: Message, attempt: string, logged: boolean, options: SendOptions) {
  const { now = () => new Date(), timeoutMs = SEND_TIMEOUT_MS } = options;
  const reason = await transmit(message, timeoutMs);
  const status = reason ? "FAILED" : "SENT";
  if (reason) console.error("[EMAIL_NOT_SENT]", message.id, reason);
  if (logged) {
    try {
      // A failure is written for this attempt only: one that fails late must not cover a newer one.
      await db.notificationLog.updateMany({
        where: { id: message.id, ...(reason && { error: attempt }) },
        data: { status, error: reason ? `${attempt}: ${reason}` : null, sentAt: reason ? null : now() },
      });
    } catch (error) {
      logFailed(message.id, error);
    }
  }
  return { status, reason };
}

/**
 * Sends one email once. The row is written first, and its id is the primary key, so a second caller is
 * turned away and gets null. Never throws.
 */
export async function sendEmail(db: Db, message: Message, options: SendOptions = {}) {
  const { id, to, subject, html } = message;
  const attempt = attemptMark(options.now?.() ?? new Date());
  let logged = true;
  try {
    await db.notificationLog.create({
      data: { id, type: NotificationType.EMAIL, recipient: to, subject, body: html, status: "PENDING", error: attempt },
      select: { id: true },
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") return null;
    // Better an email without a record than no email. The idempotency key still stops a double.
    logged = false;
    logFailed(id, error);
  }
  return deliver(db, message, attempt, logged, options);
}

export const sendOwnerAlert = (db: Db, id: string, email: Email, options?: SendOptions) =>
  sendEmail(db, { id, to: ownerAddress(), ...email }, options);

const REMOVED = "This email is too old to send again: its address and text have been removed.";

/** The admin's "Send again". The row is claimed first, so two clicks or two admins send once. */
export async function resendEmail(db: Db, body: unknown, options: SendOptions = {}) {
  const { id } = (body ?? {}) as { id?: unknown };
  if (typeof id !== "string" || !emailKind(id)) throw new SearchError("That email cannot be sent again.");

  const row = await db.notificationLog.findUnique({
    where: { id },
    select: { status: true, error: true, recipient: true, subject: true, body: true },
  });
  if (!row) throw new ChangeError("This email is no longer in the log.", 404);
  if (row.body === "") throw new ChangeError(REMOVED, 409);
  const now = options.now?.() ?? new Date();
  if (!isProblem(row, now)) {
    throw new ChangeError(row.status === "SENT" ? "This email was already sent." : "This email is being sent now.", 409);
  }

  const attempt = attemptMark(now);
  const to = isOwnerAlert(id) ? ownerAddress() : row.recipient;
  // Only if the row is still as it was read, and the daily clean-up has not emptied it since.
  const { count } = await db.notificationLog.updateMany({
    where: { id, status: row.status, error: row.error, body: { not: "" } },
    data: { status: "PENDING", error: attempt, recipient: to },
  });
  if (count !== 1) {
    const left = await db.notificationLog.findUnique({ where: { id }, select: { body: true } });
    throw new ChangeError(left?.body === "" ? REMOVED : "This email is being sent now.", 409);
  }

  const message = { id, to, subject: row.subject ?? "", html: row.body };
  return { id, ...(await deliver(db, message, attempt, true, options)) };
}

export const parseEmailSearch = (params: URLSearchParams) => ({ page: parsePage(params) });

/** Emails that failed or were cut off, newest first. The text of the email is never sent to the browser. */
export async function loadEmailProblems(db: Db, { page }: ReturnType<typeof parseEmailSearch>, now: Date) {
  const where = problemEmails(now);
  const [total, rows] = await Promise.all([
    db.notificationLog.count({ where }),
    db.notificationLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, recipient: true, subject: true, status: true, error: true, createdAt: true },
    }),
  ]);
  const items = rows.map(({ id, recipient, subject, status, error, createdAt }) => {
    const { at, reason } = readAttempt(error);
    const failed = status === "FAILED";
    return {
      id,
      kind: emailKind(id) ?? "Email",
      recipient,
      subject,
      time: (at ?? createdAt).toISOString(),
      failed,
      reason,
      mayHaveSent: !failed || !!reason?.includes(MAYBE_SENT),
      canResend: !!emailKind(id),
    };
  });
  return { items, total, page, pageSize: PAGE_SIZE };
}
