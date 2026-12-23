import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ChangeError,
  changeBookingStatus,
  changeEnquiryStatus,
  loadBookingPage,
  loadEnquiryPage,
  parseBookingSearch,
  parseEnquirySearch,
} from "../lib/adminRecords";
import { SearchError } from "../lib/orderSearch";

const booking = (query: string) => parseBookingSearch(new URLSearchParams(query));
const enquiry = (query: string) => parseEnquirySearch(new URLSearchParams(query));
// Already 23 December in India.
const NOW = new Date("2026-12-22T19:00:00Z");
const TODAY = new Date("2026-12-23T00:00:00Z");

/** Stand-in for one table that records queries. */
function fakeDb({ count = 1, row = { id: "x", tourDate: TODAY, guestCount: 2 } as object | null } = {}) {
  const calls: any = {};
  const table = {
    count: async () => 41,
    findMany: async (args: any) => ((calls.find = args), []),
    updateMany: async (args: any) => ((calls.update = args), { count }),
    findUnique: async () => row,
  };
  const db: any = { tourBooking: table, b2BInquiry: table };
  // Only reopening a cancelled booking needs these. Its rules are tested in visits.test.ts.
  db.$transaction = async (work: (tx: any) => unknown) => work(db);
  db.$executeRaw = async () => 1;
  Object.assign(table, { aggregate: async () => ({ _sum: { guestCount: 0 } }) });
  return { db, calls };
}

test("bad filters are refused", () => {
  for (const query of ["status=PAID", "status=confirmed", "when=soon", "page=0", "page=x"]) {
    assert.throws(() => booking(query), SearchError, query);
  }
  for (const query of ["status=BOOKED", "page=-1"]) assert.throws(() => enquiry(query), SearchError, query);
});

test("all bookings come newest tour date first, 20 to a page", async () => {
  const { db, calls } = fakeDb();
  const data = await loadBookingPage(db, booking("page=2"), NOW);
  assert.deepEqual(data, { items: [], total: 41, page: 2, pageSize: 20 });
  assert.deepEqual(calls.find.where, {});
  assert.deepEqual(calls.find.orderBy, [{ tourDate: "desc" }, { id: "desc" }]);
  assert.equal(calls.find.skip, 20);
  assert.equal(calls.find.take, 20);
});

test("upcoming includes today in India, soonest first; past is before today", async () => {
  const { db, calls } = fakeDb();
  await loadBookingPage(db, booking("when=upcoming&status=CONFIRMED"), NOW);
  assert.deepEqual(calls.find.where, { status: "CONFIRMED", tourDate: { gte: TODAY } });
  assert.deepEqual(calls.find.orderBy, [{ tourDate: "asc" }, { id: "asc" }]);

  await loadBookingPage(db, booking("when=past"), NOW);
  assert.deepEqual(calls.find.where, { tourDate: { lt: TODAY } });
  assert.deepEqual(calls.find.orderBy, [{ tourDate: "desc" }, { id: "desc" }]);
});

test("enquiries filter by status, newest first", async () => {
  const { db, calls } = fakeDb();
  await loadEnquiryPage(db, enquiry("status=NEW"));
  assert.deepEqual(calls.find.where, { status: "NEW" });
  assert.deepEqual(calls.find.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
});

test("a booking can be closed and reopened, only from the status the admin saw", async () => {
  for (const [from, status] of [
    ["CONFIRMED", "COMPLETED"],
    ["CONFIRMED", "CANCELLED"],
    ["CONFIRMED", "NO_SHOW"],
    ["COMPLETED", "CONFIRMED"],
    ["CANCELLED", "CONFIRMED"],
    ["NO_SHOW", "CONFIRMED"],
  ]) {
    const { db, calls } = fakeDb();
    assert.deepEqual(await changeBookingStatus(db, "b1", { status, from }), { id: "b1", status });
    assert.deepEqual(calls.update, { where: { id: "b1", status: from }, data: { status } });
  }
});

test("other booking changes and bad bodies write nothing", async () => {
  const { db, calls } = fakeDb();
  for (const body of [
    { status: "CANCELLED", from: "COMPLETED" },
    { status: "CONFIRMED", from: "CONFIRMED" },
    { status: "COMPLETED" },
    { status: "PAID", from: "CONFIRMED" },
    null,
    "COMPLETED",
  ]) {
    await assert.rejects(changeBookingStatus(db, "b1", body), SearchError, JSON.stringify(body));
  }
  assert.equal(calls.update, undefined);
});

test("an enquiry can move to any other status", async () => {
  const { db, calls } = fakeDb();
  await changeEnquiryStatus(db, "e1", { status: "NEW", from: "REJECTED" });
  assert.deepEqual(calls.update, { where: { id: "e1", status: "REJECTED" }, data: { status: "NEW" } });
  await assert.rejects(changeEnquiryStatus(db, "e1", { status: "NEW", from: "NEW" }), SearchError);
});

test("nothing changed means missing (404) or changed meanwhile (409)", async () => {
  const changes = [
    (db: any) => changeBookingStatus(db, "b1", { status: "COMPLETED", from: "CONFIRMED" }),
    (db: any) => changeEnquiryStatus(db, "e1", { status: "APPROVED", from: "NEW" }),
  ];
  for (const change of changes) {
    await assert.rejects(change(fakeDb({ count: 0, row: null }).db), new ChangeError("Not found.", 404));
    await assert.rejects(
      change(fakeDb({ count: 0 }).db),
      (error: ChangeError) => error.status === 409 && error.message === "This just changed. Refresh and try again."
    );
  }
});
