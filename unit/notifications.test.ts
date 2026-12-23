import { beforeEach, afterEach, test, mock } from "node:test";
import assert from "node:assert/strict";
import { ChangeError } from "../lib/adminRecords";
import {
  emailAfterPayment,
  emailEnquiry,
  emailOrderStatus,
  emailStayRequest,
  emailVisitRequest,
} from "../lib/emailEvents";
import { loadEmailProblems, resendEmail, sendEmail, sendOwnerAlert } from "../lib/notifications";
import { SearchError } from "../lib/orderSearch";

const NOW = new Date("2026-12-23T10:00:00Z");
const now = () => NOW;
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

// ---------- Fakes ----------

type Posted = { to: string[]; subject: string; html: string; key: string };
let posted: Posted[];
let logged: string[];
/** What Resend answers next. */
let answer: () => Response | Promise<Response>;

const accepted = () => Response.json({ id: "sample-email" });
const refusal = (statusCode: number, name: string) => () =>
  Response.json({ name, statusCode, message: "No such address: buyer@example.test" }, { status: statusCode });

const saved = { ...process.env };

beforeEach(() => {
  posted = [];
  logged = [];
  answer = accepted;
  process.env.RESEND_API_KEY = "re_made_up";
  process.env.OWNER_ALERT_EMAIL = "owner@example.test";
  delete process.env.RESEND_BASE_URL;
  // As deployed: outside production the Resend package prints its own errors, message and all.
  Object.assign(process.env, { NODE_ENV: "production" });
  // Resend is the real package; only the network under it is fake.
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.resend.com/emails");
    const key = new Headers(init.headers).get("idempotency-key")!;
    posted.push({ ...JSON.parse(init.body as string), key });
    return answer();
  });
  for (const level of ["log", "warn", "error"] as const) {
    mock.method(console, level, (...parts: unknown[]) => logged.push(parts.map((part) => JSON.stringify(part)).join(" ")));
  }
});

afterEach(() => {
  mock.restoreAll();
  process.env = { ...saved };
});

const matches = (row: any, where: any): boolean =>
  Object.entries(where).every(([key, value]: [string, any]) => {
    if (key === "OR") return value.some((one: any) => matches(row, one));
    if (value && typeof value === "object") {
      return "not" in value ? row[key] !== value.not : row[key] !== null && row[key] < value.lt;
    }
    return row[key] === value;
  });

const pick = (row: any, select: object) => Object.fromEntries(Object.keys(select).map((key) => [key, row[key]]));

/** The email log, with its primary key, and the records the emails are about. */
function fakeDb(records: { order?: object; booking?: object; enquiry?: object; stay?: object } = {}) {
  const rows = new Map<string, any>();
  const db: any = {
    notificationLog: {
      async create({ data }: any) {
        if (rows.has(data.id)) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        rows.set(data.id, { sentAt: null, createdAt: NOW, ...data });
        return { id: data.id };
      },
      async updateMany({ where, data }: any) {
        const found = [...rows.values()].filter((row) => matches(row, where));
        found.forEach((row) => Object.assign(row, data));
        return { count: found.length };
      },
      async findUnique({ where, select }: any) {
        const row = rows.get(where.id);
        return row ? pick(row, select) : null;
      },
      async count({ where }: any) {
        return [...rows.values()].filter((row) => matches(row, where)).length;
      },
      async findMany({ where, select, skip, take }: any) {
        return [...rows.values()]
          .filter((row) => matches(row, where))
          .slice(skip, skip + take)
          .map((row) => pick(row, select));
      },
    },
    order: { findUnique: async () => records.order ?? null },
    tourBooking: { findUnique: async () => records.booking ?? null },
    b2BInquiry: { findUnique: async () => records.enquiry ?? null },
    farmStayRequest: { findUnique: async () => records.stay ?? null },
  };
  return { db, rows };
}

const message = { id: "order-confirmation:o1", to: "buyer@example.test", subject: "Sample subject", html: "<p>Sample</p>" };

const order = {
  id: "o1",
  orderNumber: "SAMPLE-1",
  status: "PROCESSING",
  total: 600,
  guestName: "Test Buyer",
  guestEmail: "buyer@example.test",
  shippingName: "Test Receiver",
  shippingPhone: "9000000000",
  shippingAddress: "1 Test Road",
  shippingCity: "Testville",
  shippingState: "Test State",
  shippingPincode: "110001",
  refundReason: "Paid but stock was not available",
  trackingNumber: "TRACK-1",
  trackingUrl: "https://track.example.test/1",
  deliveryDate: new Date("2027-01-05T00:00:00Z"),
  items: [{ quantityKg: "5.00", product: { name: "Sample Apple" } }],
};

const paid = (outcome: "paid" | "already_paid" | "refund_required" | "duplicate_payment") => ({
  outcome,
  order: { id: "o1" },
});

/** A row as a failed or cut off send leaves it. */
const row = (id: string, status: string, error: string | null, extra: object = {}) => ({
  id,
  type: "EMAIL",
  recipient: "buyer@example.test",
  subject: "Sample subject",
  body: "<p>Stored body</p>",
  status,
  error,
  sentAt: null,
  createdAt: new Date(minutesAgo(60)),
  ...extra,
});

// ---------- Sending ----------

test("a send is logged before it is posted, then marked sent", async () => {
  const { db, rows } = fakeDb();
  let whilePosting = "";
  answer = () => {
    whilePosting = rows.get(message.id).status;
    return accepted();
  };
  assert.deepEqual(await sendEmail(db, message, { now }), { status: "SENT", reason: null });
  assert.equal(whilePosting, "PENDING");
  const { status, sentAt, error, recipient, body } = rows.get(message.id);
  assert.deepEqual([status, sentAt, error, recipient, body], ["SENT", NOW, null, message.to, message.html]);
  assert.equal(posted.length, 1);
  assert.deepEqual(posted[0].to, [message.to]);
  assert.match(posted[0].key, /^order-confirmation:o1\/[0-9a-f]{16}$/);
});

test("the idempotency key follows the content", async () => {
  await sendEmail(fakeDb().db, message);
  await sendEmail(fakeDb().db, message);
  await sendEmail(fakeDb().db, { ...message, html: "<p>Other</p>" });
  assert.equal(posted[0].key, posted[1].key);
  assert.notEqual(posted[0].key, posted[2].key);
});

test("the same id is never sent twice", async () => {
  const { db } = fakeDb();
  const [first, second] = await Promise.all([sendEmail(db, message), sendEmail(db, message)]);
  assert.deepEqual([first?.status, second], ["SENT", null]);
  assert.equal(await sendEmail(db, message), null);
  assert.equal(posted.length, 1);
});

/** Sends with that answer and returns the reason kept in the log. */
async function failure(reply: typeof answer, timeoutMs?: number) {
  const { db, rows } = fakeDb();
  answer = reply;
  const result = await sendEmail(db, message, { now, timeoutMs });
  assert.equal(result!.status, "FAILED");
  const { status, error, sentAt } = rows.get(message.id);
  assert.deepEqual([status, error, sentAt], ["FAILED", `attempt ${NOW.toISOString()}: ${result!.reason}`, null]);
  // Nothing personal or secret goes to the log table's reason or to the server log.
  assert.doesNotMatch(error + logged.join("\n"), /buyer@|re_made_up|No such address/);
  return result!.reason;
}

test("a refusal that Resend answers with, rather than throws, is a failure", async () => {
  assert.equal(await failure(refusal(422, "validation_error")), "Resend refused it (validation_error, 422)");
  assert.equal(await failure(refusal(429, "rate_limit_exceeded")), "Resend refused it (rate_limit_exceeded, 429)");
});

test("a server error, a send still running or a lost connection may have gone out", async () => {
  const lost = () => Promise.reject(new TypeError("socket hang up"));
  for (const reply of [refusal(500, "application_error"), refusal(409, "concurrent_idempotent_requests"), lost]) {
    assert.match((await failure(reply))!, /^No clear answer from Resend \(\w+\), so it may have been sent$/);
  }
});

test("no answer in time is a failure that may have been sent", async () => {
  const silent = () => new Promise<Response>(() => {});
  assert.equal(await failure(silent, 20), "No answer in 0.02 seconds, so it may have been sent");
});

test("a missing key or owner address is a failure that names the setting, never a fake send", async () => {
  delete process.env.RESEND_API_KEY;
  assert.equal(await failure(accepted), "RESEND_API_KEY is not set");

  process.env.RESEND_API_KEY = "re_made_up";
  delete process.env.OWNER_ALERT_EMAIL;
  const { db, rows } = fakeDb();
  const result = await sendOwnerAlert(db, "owner-order:o1", { subject: "Sample", html: "<p>Sample</p>" });
  assert.deepEqual(result, { status: "FAILED", reason: "OWNER_ALERT_EMAIL is not set" });
  assert.equal(rows.get("owner-order:o1").status, "FAILED");
  assert.equal(posted.length, 0);
});

test("when the log cannot be written the email still goes, and nothing personal is printed", async () => {
  const { db } = fakeDb();
  const broken = async () => {
    throw Object.assign(new Error("Insert of buyer@example.test failed"), { code: "P1001" });
  };
  db.notificationLog.create = broken;
  db.notificationLog.updateMany = broken;
  assert.deepEqual(await sendEmail(db, message), { status: "SENT", reason: null });
  assert.equal(posted.length, 1);
  assert.match(logged.join("\n"), /EMAIL_LOG_FAILED.*order-confirmation:o1.*P1001/);
  assert.doesNotMatch(logged.join("\n"), /buyer@|Sample subject/);
});

test("a log that fails after the send does not make it throw", async () => {
  const { db } = fakeDb();
  db.notificationLog.updateMany = async () => {
    throw new Error("Database is down");
  };
  assert.equal((await sendEmail(db, message))!.status, "SENT");
});

// ---------- What is sent when ----------

test("verify and the webhook at once send one email to the buyer and one to the owner", async () => {
  const { db, rows } = fakeDb({ order });
  await Promise.all([emailAfterPayment(db, paid("paid"), "pay_1"), emailAfterPayment(db, paid("already_paid"), "pay_1")]);
  await emailAfterPayment(db, paid("already_paid"), "pay_1");
  assert.deepEqual(posted.map((email) => email.to[0]).sort(), ["buyer@example.test", "owner@example.test"]);
  assert.deepEqual([...rows.keys()].sort(), ["order-confirmation:o1", "owner-order:o1"]);
  const alert = posted.find((email) => email.to[0] === "owner@example.test")!;
  for (const text of ["SAMPLE-1", "Sample Apple: 5 kg", "₹600", "Test Receiver", "9000000000", "1 Test Road, Testville"]) {
    assert.ok(alert.html.includes(text), text);
  }
});

test("an already paid order whose first caller sent nothing is caught up", async () => {
  const { db } = fakeDb({ order });
  await emailAfterPayment(db, paid("already_paid"), "pay_1");
  assert.equal(posted.length, 2);
});

test("an order with no buyer email still alerts the owner", async () => {
  const { db, rows } = fakeDb({ order: { ...order, guestEmail: null } });
  await emailAfterPayment(db, paid("paid"), "pay_1");
  assert.deepEqual([...rows.keys()], ["owner-order:o1"]);
});

test("money for an order that cannot go out alerts the owner only, once", async () => {
  const { db, rows } = fakeDb({ order: { ...order, status: "CANCELLED" } });
  await emailAfterPayment(db, paid("refund_required"), "pay_1");
  await emailAfterPayment(db, paid("refund_required"), "pay_1");
  assert.deepEqual([...rows.keys()], ["owner-refund:o1"]);
  assert.equal(posted.length, 1);
  assert.match(posted[0].html, /Do not pack or ship it/);
  assert.match(posted[0].html, /Paid but stock was not available/);
});

test("each second payment alerts the owner once", async () => {
  const { db, rows } = fakeDb({ order });
  await emailAfterPayment(db, paid("duplicate_payment"), "pay_2");
  await emailAfterPayment(db, paid("duplicate_payment"), "pay_2");
  await emailAfterPayment(db, paid("duplicate_payment"), "pay_3");
  assert.deepEqual([...rows.keys()], ["owner-second-payment:pay_2", "owner-second-payment:pay_3"]);
  assert.match(posted[0].html, /Refund only the second payment/);
});

test("shipped and delivered emails go to the buyer once each", async () => {
  const { db, rows } = fakeDb();
  for (const status of ["SHIPPED", "SHIPPED", "DELIVERED", "DELIVERED"] as const) {
    await emailOrderStatus(db, order, status);
  }
  await emailOrderStatus(db, { ...order, id: "o2", guestEmail: null }, "SHIPPED");
  assert.deepEqual([...rows.keys()], ["order-shipped:o1", "order-delivered:o1"]);
  assert.match(posted[0].subject, /Shipped! SAMPLE-1/);
  assert.match(posted[1].subject, /Delivered! SAMPLE-1/);
});

test("visit and enquiry alerts go to the owner", async () => {
  const { db, rows } = fakeDb({
    booking: {
      bookingNumber: "CHP-TOUR-1",
      tourDate: new Date("2027-01-05T00:00:00Z"),
      tourSlot: "MORNING_9AM",
      guestCount: 2,
      guestName: "Test Guest",
      guestPhone: "9000000000",
      guestEmail: "guest@example.test",
      amount: "1000.00",
      specialRequests: null,
    },
    enquiry: {
      inquiryNumber: "CHP-B2B-1",
      companyName: "Sample Company",
      contactName: "Test Contact",
      designation: null,
      phone: "9000000000",
      email: "trade@example.test",
      businessType: "EXPORTER",
      annualVolumeKg: "5000.00",
      targetPrice: null,
      varieties: ["ROYAL_DELICIOUS"],
      deliveryCity: "Testville",
      deliveryState: "Test State",
      deliveryPincode: "110001",
      packagingType: "CARTON_10KG",
      deliveryFrequency: "MONTHLY",
      startDate: new Date("2027-01-05T00:00:00Z"),
      contractMonths: 12,
      specialRequirements: null,
    },
  });
  await emailVisitRequest(db, "b1");
  await emailEnquiry(db, "e1");
  assert.deepEqual([...rows.keys()], ["owner-visit:b1", "owner-enquiry:e1"]);
  assert.deepEqual(posted.map((email) => email.to[0]), ["owner@example.test", "owner@example.test"]);
  assert.match(posted[0].html, /₹1,000/);
  assert.match(posted[1].html, /Fruit exporter/);
});

test("a stay request alerts the owner once, and can be sent again after a failure", async () => {
  const { db, rows } = fakeDb({
    stay: {
      requestNumber: "CHP-STAY-000001",
      stayType: "ROOM",
      guestCount: 2,
      checkIn: new Date("2027-09-11T00:00:00Z"),
      checkOut: new Date("2027-09-12T00:00:00Z"),
      mealsWanted: false,
      guestName: "Test Guest",
      guestPhone: "9000000000",
      guestEmail: "guest@example.test",
      specialRequests: null,
    },
  });
  answer = refusal(422, "validation_error");
  await emailStayRequest(db, "s1", { now });
  assert.equal(rows.get("owner-stay:s1").status, "FAILED");
  const [item] = (await loadEmailProblems(db, { page: 1 }, NOW)).items;
  assert.equal(item.kind, "Farm stay request alert to you");
  assert.equal(item.canResend, true);

  answer = accepted;
  process.env.OWNER_ALERT_EMAIL = "other@example.test";
  assert.equal((await resendEmail(db, { id: "owner-stay:s1" }, { now })).status, "SENT");
  await emailStayRequest(db, "s1", { now });
  assert.deepEqual(posted.map((email) => email.to[0]), ["owner@example.test", "other@example.test"]);
  assert.match(posted[1].subject, /^Stay request CHP-STAY-000001: .*, 1 night$/);
});

test("a record that cannot be read never makes an email step throw", async () => {
  const { db } = fakeDb();
  db.order.findUnique = async () => {
    throw new Error("Database is down for buyer@example.test");
  };
  await emailAfterPayment(db, paid("paid"), "pay_1");
  await emailAfterPayment(db, paid("duplicate_payment"), "pay_1");
  await emailVisitRequest(db, "missing");
  await emailEnquiry(db, "missing");
  assert.equal(posted.length, 0);
  assert.equal(logged.length, 4);
  assert.doesNotMatch(logged.join("\n"), /buyer@/);
});

// ---------- Admin ----------

test("problem emails are failed ones and ones cut off over 10 minutes ago, without their text", async () => {
  const { db, rows } = fakeDb();
  for (const item of [
    row("owner-order:o1", "FAILED", `attempt ${minutesAgo(1)}: RESEND_API_KEY is not set`),
    row("owner-visit:b1", "PENDING", `attempt ${minutesAgo(11)}`),
    row("owner-visit:b2", "PENDING", `attempt ${minutesAgo(9)}`),
    row("owner-visit:b3", "SENT", null),
  ]) {
    rows.set(item.id, item);
  }
  const { items, total } = await loadEmailProblems(db, { page: 1 }, NOW);
  assert.equal(total, 2);
  assert.deepEqual(items.map(({ id, failed, reason, mayHaveSent, time }) => [id, failed, reason, mayHaveSent, time]), [
    ["owner-order:o1", true, "RESEND_API_KEY is not set", false, minutesAgo(1)],
    ["owner-visit:b1", false, null, true, minutesAgo(11)],
  ]);
  assert.doesNotMatch(JSON.stringify(items), /Stored body/);
});

const refused = (status: number) => (error: unknown) => error instanceof ChangeError && error.status === status;

test("two people pressing send again at once send it once", async () => {
  const { db, rows } = fakeDb();
  rows.set("order-shipped:o1", row("order-shipped:o1", "FAILED", `attempt ${minutesAgo(1)}: Resend refused it`));
  const results = await Promise.allSettled([
    resendEmail(db, { id: "order-shipped:o1" }, { now }),
    resendEmail(db, { id: "order-shipped:o1" }, { now }),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);
  assert.ok(refused(409)((results.find((result) => result.status === "rejected") as PromiseRejectedResult).reason));
  assert.equal(posted.length, 1);
  // The stored text, to the stored address.
  assert.deepEqual([posted[0].html, posted[0].to[0]], ["<p>Stored body</p>", "buyer@example.test"]);
  assert.equal(rows.get("order-shipped:o1").status, "SENT");
  await assert.rejects(resendEmail(db, { id: "order-shipped:o1" }, { now }), refused(409));
  assert.equal(posted.length, 1);
});

test("an owner alert is sent again to the address set now", async () => {
  const { db, rows } = fakeDb();
  rows.set("owner-order:o1", row("owner-order:o1", "FAILED", "attempt 2026-12-22T00:00:00.000Z: x", { recipient: "" }));
  process.env.OWNER_ALERT_EMAIL = "new-owner@example.test";
  assert.equal((await resendEmail(db, { id: "owner-order:o1" }, { now })).status, "SENT");
  assert.deepEqual(posted[0].to, ["new-owner@example.test"]);
  assert.equal(rows.get("owner-order:o1").recipient, "new-owner@example.test");
});

test("a cut off send can be sent again after 10 minutes, and not before", async () => {
  const { db, rows } = fakeDb();
  rows.set("owner-visit:b1", row("owner-visit:b1", "PENDING", `attempt ${minutesAgo(9)}`));
  await assert.rejects(resendEmail(db, { id: "owner-visit:b1" }, { now }), refused(409));
  rows.get("owner-visit:b1").error = `attempt ${minutesAgo(11)}`;
  assert.equal((await resendEmail(db, { id: "owner-visit:b1" }, { now })).status, "SENT");
  assert.equal(posted.length, 1);
});

test("a send again that fails says why and can be tried once more", async () => {
  const { db, rows } = fakeDb();
  rows.set("owner-visit:b1", row("owner-visit:b1", "FAILED", `attempt ${minutesAgo(1)}: x`));
  answer = refusal(422, "validation_error");
  const result = await resendEmail(db, { id: "owner-visit:b1" }, { now });
  assert.deepEqual(result, { id: "owner-visit:b1", status: "FAILED", reason: "Resend refused it (validation_error, 422)" });
  answer = accepted;
  assert.equal((await resendEmail(db, { id: "owner-visit:b1" }, { now })).status, "SENT");
});

test("an attempt that fails late does not cover a newer one", async () => {
  const { db, rows } = fakeDb();
  answer = () => {
    rows.get(message.id).error = "attempt of someone else";
    return refusal(422, "validation_error")();
  };
  await sendEmail(db, message);
  assert.deepEqual([rows.get(message.id).status, rows.get(message.id).error], ["PENDING", "attempt of someone else"]);
});

test("only known kinds that are in the log can be sent again", async () => {
  const { db, rows } = fakeDb();
  rows.set("cuid123", row("cuid123", "FAILED", null));
  for (const body of [null, {}, { id: 1 }, { id: "cuid123" }, { id: "owner-order:" }, { id: "toString:o1" }]) {
    await assert.rejects(resendEmail(db, body, { now }), SearchError, JSON.stringify(body));
  }
  await assert.rejects(resendEmail(db, { id: "owner-order:none" }, { now }), refused(404));
  assert.equal(posted.length, 0);
});
