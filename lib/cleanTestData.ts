/**
 * Removes test data before going live. It cannot know what is test data, so the owner says: rows made
 * before a day, and batches by name. Lists only, unless told to delete. Products, users and stock are
 * never touched. `connect` is passed in so tests can use a fake.
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { BATCH_CODE, normalizeBatchCode } from "./batchInput";
import { indiaDate } from "./dashboard";
import { isMissingTable } from "./refunds";

const KINDS = ["orders", "visits", "stays", "enquiries", "reviews", "emails"] as const;
type Kind = (typeof KINDS)[number];

export const USAGE = `Usage: npm run clean:test-data -- --before YYYY-MM-DD [options]
  --before YYYY-MM-DD  rows made before the start of that day in India (required)
  --only LIST          some of ${KINDS.join(",")} (or "batches" for named batches alone)
  --batch CODE         also this harvest batch; may be repeated
  --include-paid       also orders that were paid
  --confirm-delete     delete what is listed. Without it nothing is changed`;

export type Options = {
  before: string;
  cutoff: Date;
  kinds: Set<Kind>;
  batches: string[];
  includePaid: boolean;
  confirm: boolean;
};

/** Returns a message for anything unknown or malformed, so a mistyped option never does something else. */
export function readOptions(argv: string[], now: Date): Options | string {
  let before: string | undefined;
  let only: string[] | undefined;
  const batches: string[] = [];
  let includePaid = false;
  let confirm = false;

  for (let i = 0; i < argv.length; i++) {
    const option = argv[i];
    if (option === "--confirm-delete") confirm = true;
    else if (option === "--include-paid") includePaid = true;
    else if (option === "--before" || option === "--only" || option === "--batch") {
      const value = argv[++i];
      if (value === undefined || value.startsWith("-")) return `${option} needs a value.`;
      if (option === "--batch") {
        const code = normalizeBatchCode(value);
        if (!BATCH_CODE.test(code)) return "That is not a batch code.";
        if (!batches.includes(code)) batches.push(code);
      } else if (option === "--before") {
        if (before !== undefined) return "Give --before once.";
        before = value;
      } else {
        if (only) return "Give --only once, with commas between kinds.";
        only = value.split(",");
      }
    } else return `Unknown option: ${option}`;
  }

  if (before === undefined) return "--before YYYY-MM-DD is required.";
  const cutoff = new Date(`${before}T00:00:00+05:30`);
  // Round trip, because dates such as 31 February would otherwise roll over.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before) || Number.isNaN(cutoff.getTime()) || indiaDate(cutoff) !== before) {
    return "--before is not a real date. Write it as YYYY-MM-DD.";
  }
  if (before > indiaDate(now)) return "--before cannot be later than today.";

  if (only?.some((kind) => kind !== "batches" && !(KINDS as readonly string[]).includes(kind))) {
    return `--only takes ${KINDS.join(",")} or batches.`;
  }
  if (only?.includes("batches") && !batches.length) return "--only batches needs --batch CODE.";
  const kinds = new Set(KINDS.filter((kind) => !only || only.includes(kind)));

  return { before, cutoff, kinds, batches, includePaid, confirm };
}

/**
 * Where the address points, without the user, password or settings. Null if it cannot be read.
 * The Supabase pooler has one host for many projects, so there the project id in "postgres.<id>" is given too.
 */
export function databaseTarget(url: string | undefined) {
  try {
    const { protocol, hostname, port, pathname, username } = new URL(url ?? "");
    if (!/^postgres(ql)?:$/.test(protocol) || !hostname) return null;
    const project = hostname.endsWith(".pooler.supabase.com") ? /^postgres\.([a-z0-9]+)$/.exec(username)?.[1] : undefined;
    return {
      host: port ? `${hostname}:${port}` : hostname,
      database: pathname.slice(1) || "(default)",
      ...(project && { project }),
    };
  } catch {
    return null;
  }
}

type Db = Pick<
  PrismaClient,
  | "order"
  | "orderItem"
  | "orderRefund"
  | "tourBooking"
  | "farmStayRequest"
  | "b2BInquiry"
  | "review"
  | "notificationLog"
  | "batchTraceability"
  | "$transaction"
  | "$disconnect"
>;
type Print = (line: string) => void;

/** Null if the table is not in this database. */
async function ifThere<T>(query: () => PromiseLike<T>) {
  try {
    return await query();
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
}

/** Only an id or number, the day, a status and an amount: never anything about a person. */
function line(id: string, createdAt: Date, status: string, amount?: unknown) {
  const money = amount === undefined ? "" : `  ₹${Number(amount).toFixed(2)}`;
  return `  ${id}  ${indiaDate(createdAt)}  ${status}${money}`;
}

const PAID = ["COMPLETED", "REFUNDED"] as const;

type OrderRow = {
  holdExpiresAt: Date | null;
  paymentStatus: string;
  razorpayPaymentId: string | null;
};

const isWaiting = (order: OrderRow, now: Date) => !!order.holdExpiresAt && order.holdExpiresAt > now;
const isPaid = (order: OrderRow) =>
  (PAID as readonly string[]).includes(order.paymentStatus) || order.razorpayPaymentId !== null;

/** The same rules as the list, checked again as the rows are deleted. */
function ordersToDelete(ids: string[], { cutoff, includePaid }: Options, now: Date): Prisma.OrderWhereInput {
  return {
    id: { in: ids },
    createdAt: { lt: cutoff },
    OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: now } }],
    ...(!includePaid && { paymentStatus: { notIn: [...PAID] }, razorpayPaymentId: null }),
  };
}

async function listOrders(db: Db, options: Options, now: Date, print: Print) {
  const orders = await ifThere(() =>
    db.order.findMany({
      where: { createdAt: { lt: options.cutoff } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        status: true,
        paymentStatus: true,
        total: true,
        holdExpiresAt: true,
        razorpayPaymentId: true,
      },
    })
  );
  if (!orders) {
    print("Orders: no table in this database.");
    return [];
  }

  const waiting = orders.filter((order) => isWaiting(order, now));
  const rest = orders.filter((order) => !isWaiting(order, now));
  const unpaid = rest.filter((order) => !isPaid(order));
  const paid = rest.filter(isPaid);
  const show = (heading: string, rows: typeof orders) => {
    print(`${heading}: ${rows.length}`);
    for (const order of rows) {
      print(line(order.orderNumber, order.createdAt, `${order.status}/${order.paymentStatus}`, order.total));
    }
  };

  show("Orders not paid", unpaid);
  show(options.includePaid ? "Paid orders, to be deleted too" : "Paid orders, kept (--include-paid deletes them)", paid);
  if (waiting.length) show("Orders waiting for payment, never deleted", waiting);
  return (options.includePaid ? rest : unpaid).map((order) => order.id);
}

/** Lists one kind of row and returns the ids, or none if its table is not there. */
async function list<Row extends { id: string }>(
  heading: string,
  query: () => PromiseLike<Row[]>,
  describe: (row: Row) => string,
  print: Print
) {
  const rows = await ifThere(query);
  if (!rows) {
    print(`${heading}: no table in this database.`);
    return [];
  }
  print(`${heading}: ${rows.length}`);
  for (const row of rows) print(describe(row));
  return rows.map((row) => row.id);
}

/** Lists what matches, then deletes exactly those rows if the options say so. */
export async function cleanTestData(db: Db, options: Options, print: Print, now: () => Date = () => new Date()) {
  const { before, cutoff, kinds, batches, confirm } = options;
  const wanted = <T>(kind: Kind, rows: () => Promise<T[]>): Promise<T[]> | T[] => (kinds.has(kind) ? rows() : []);
  const older = { createdAt: { lt: cutoff } };
  const oldestFirst = { createdAt: "asc" as const };

  print(`Rows made before ${before} (India).`);
  const orderIds = await wanted("orders", () => listOrders(db, options, now(), print));
  // Asked outside the transaction: a failed query would spoil it.
  const hasRefunds =
    !!orderIds.length && (await ifThere(() => db.orderRefund.count({ where: { orderId: { in: orderIds } } }))) !== null;
  const visitIds = await wanted("visits", () =>
    list(
      "Visit requests",
      () =>
        db.tourBooking.findMany({
          where: older,
          orderBy: oldestFirst,
          select: { id: true, bookingNumber: true, createdAt: true, status: true, amount: true },
        }),
      (row) => line(row.bookingNumber, row.createdAt, row.status, row.amount),
      print
    )
  );
  const stayIds = await wanted("stays", () =>
    list(
      "Farm stay requests",
      () =>
        db.farmStayRequest.findMany({
          where: older,
          orderBy: oldestFirst,
          select: { id: true, requestNumber: true, createdAt: true, status: true },
        }),
      (row) => line(row.requestNumber, row.createdAt, row.status),
      print
    )
  );
  const enquiryIds = await wanted("enquiries", () =>
    list(
      "Wholesale enquiries",
      () =>
        db.b2BInquiry.findMany({
          where: older,
          orderBy: oldestFirst,
          select: { id: true, inquiryNumber: true, createdAt: true, status: true },
        }),
      (row) => line(row.inquiryNumber, row.createdAt, row.status),
      print
    )
  );
  const reviewIds = await wanted("reviews", () =>
    list(
      "Reviews",
      () => db.review.findMany({ where: older, orderBy: oldestFirst, select: { id: true, createdAt: true, isFeatured: true } }),
      (row) => line(row.id, row.createdAt, row.isFeatured ? "on the site" : "not on the site"),
      print
    )
  );
  const emailIds = await wanted("emails", () =>
    list(
      "Email log rows",
      () => db.notificationLog.findMany({ where: older, orderBy: oldestFirst, select: { id: true, createdAt: true, status: true } }),
      (row) => line(row.id, row.createdAt, row.status),
      print
    )
  );
  let batchIds: string[] = [];
  if (batches.length) {
    const found = new Set<string>();
    batchIds = await list(
      "Named batches",
      () =>
        db.batchTraceability.findMany({
          where: { batchCode: { in: batches } },
          orderBy: oldestFirst,
          select: { id: true, batchCode: true, createdAt: true, isVerified: true },
        }),
      (row) => {
        found.add(row.batchCode);
        return line(row.batchCode, row.createdAt, row.isVerified ? "verified" : "not verified");
      },
      print
    );
    for (const code of batches.filter((code) => !found.has(code))) print(`  No batch ${code}.`);
  }

  print("Stock is not changed. Products and users are never deleted here: remove products in admin.");
  if (!confirm) {
    print("Nothing was changed. To delete what is listed, run again with --confirm-delete.");
    return;
  }

  const removed = await db.$transaction(
    async (tx) => {
      const totals: [string, number, number][] = [];
      if (orderIds.length) {
        const lines = () => tx.orderItem.count({ where: { orderId: { in: orderIds } } });
        const refunds = async () => (hasRefunds ? tx.orderRefund.count({ where: { orderId: { in: orderIds } } }) : 0);
        const linesBefore = await lines();
        const refundsBefore = await refunds();
        const { count } = await tx.order.deleteMany({ where: ordersToDelete(orderIds, options, now()) });
        // Lines and refunds go with their order in the database itself.
        totals.push(["orders", count, orderIds.length]);
        const linesGone = linesBefore - (await lines());
        const refundsGone = refundsBefore - (await refunds());
        totals.push(["order lines", linesGone, linesGone], ["refund records", refundsGone, refundsGone]);
      }
      const remove = async (
        label: string,
        ids: string[],
        run: (where: { id: { in: string[] }; createdAt: { lt: Date } }) => PromiseLike<{ count: number }>
      ) => {
        if (ids.length) totals.push([label, (await run({ id: { in: ids }, ...older })).count, ids.length]);
      };
      await remove("visit requests", visitIds, (where) => tx.tourBooking.deleteMany({ where }));
      await remove("farm stay requests", stayIds, (where) => tx.farmStayRequest.deleteMany({ where }));
      await remove("wholesale enquiries", enquiryIds, (where) => tx.b2BInquiry.deleteMany({ where }));
      await remove("reviews", reviewIds, (where) => tx.review.deleteMany({ where }));
      await remove("email log rows", emailIds, (where) => tx.notificationLog.deleteMany({ where }));
      // Named, so not held to the date.
      if (batchIds.length) {
        const { count } = await tx.batchTraceability.deleteMany({
          where: { id: { in: batchIds }, batchCode: { in: batches } },
        });
        totals.push(["batches", count, batchIds.length]);
      }
      return totals;
    },
    { maxWait: 10_000, timeout: 60_000 }
  );

  print("Deleted:");
  for (const [label, count, listed] of removed) {
    const kept = listed > count ? ` (${listed - count} listed but kept: changed or gone since)` : "";
    print(`  ${label}: ${count}${kept}`);
  }
  if (!removed.length) print("  nothing");
}

type Run = { url: string | undefined; connect: (url: string) => Db; print: Print; now?: () => Date };

/** The whole command. Returns the exit code. Nothing is connected until the options are good. */
export async function runCleanUp(argv: string[], { url, connect, print, now = () => new Date() }: Run) {
  const options = readOptions(argv, now());
  if (typeof options === "string") {
    print(`${options}\n${USAGE}`);
    return 1;
  }
  const target = databaseTarget(url);
  if (!target) {
    print("DATABASE_URL is not set to a PostgreSQL address. Set it in the shell.");
    return 1;
  }
  print(`Database host: ${target.host}\nDatabase name: ${target.database}`);
  if (target.project) print(`Supabase project: ${target.project}`);

  let db: Db | undefined;
  try {
    db = connect(url!);
    await cleanTestData(db, options, print, now);
    return 0;
  } catch (error) {
    // Only the kind of error: a database message can repeat a row or the address.
    const { name, code, errorCode } = (error ?? {}) as { name?: string; code?: string; errorCode?: string };
    print(`Failed: ${[name, code ?? errorCode].filter(Boolean).join(" ")}`);
    if (options.confirm) print("Check by listing again before you rely on what was deleted.");
    return 1;
  } finally {
    await db?.$disconnect();
  }
}
