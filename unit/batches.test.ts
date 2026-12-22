import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { ChangeError } from "../lib/adminRecords";
import { parseBatch } from "../lib/batchInput";
import { createBatch, loadBatchPage, parseBatchSearch, updateBatch } from "../lib/batchRecords";
import { SearchError } from "../lib/orderSearch";

// Already 23 December in India.
const NOW = new Date("2026-12-22T19:00:00Z");
const EARLIER = new Date("2026-11-01T00:00:00Z");

const form = {
  batchCode: " test-2026-a1 ",
  productId: "p1",
  harvestDate: "2026-09-10",
  treeBlock: "Block A",
  farmerName: "Test Farmer",
  altitudeMeters: 2000,
  packedDate: "2026-09-10",
  packedBy: "Test Packer",
};

const refusedOn = (field: string, status = 400) => (error: ChangeError) =>
  error instanceof ChangeError && error.status === status && error.field === field;

test("the code is trimmed and capitalised, and dates are UTC midnight", () => {
  const batch = parseBatch({ ...form, pickedBy: " Asha, ,Ravi ", farmerNotes: " " }, NOW);
  assert.equal(batch.batchCode, "TEST-2026-A1");
  assert.equal(batch.harvestDate.toISOString(), "2026-09-10T00:00:00.000Z");
  assert.deepEqual(batch.pickedBy, ["Asha", "Ravi"]);
  assert.equal(batch.farmerNotes, null);
});

test("codes the public lookup cannot find are refused", () => {
  for (const batchCode of ["", "AB", "TEST 1", "TEST_1", "TEST/1", "A".repeat(41)]) {
    assert.throws(() => parseBatch({ ...form, batchCode }, NOW), refusedOn("batchCode"), batchCode);
  }
});

test("dates must be real, not ahead, and in order", () => {
  for (const harvestDate of ["2026-02-31", "10/09/2026", "2026-12-24", ""]) {
    assert.throws(() => parseBatch({ ...form, harvestDate, packedDate: "2026-12-30" }, NOW), refusedOn("harvestDate"), harvestDate);
  }
  // Today in India is allowed.
  parseBatch({ ...form, harvestDate: "2026-12-23", packedDate: "2026-12-23" }, NOW);
  assert.throws(() => parseBatch({ ...form, packedDate: "2026-09-09" }, NOW), refusedOn("packedDate"));
});

test("required details, numbers and photo links are checked", () => {
  for (const [field, value] of [
    ["productId", ""],
    ["treeBlock", " "],
    ["farmerName", undefined],
    ["altitudeMeters", undefined],
    ["altitudeMeters", 0],
    ["packedBy", ""],
    ["coldStorageDays", -1],
    ["images", ["http://example.com/a.jpg"]],
  ] as const) {
    assert.throws(() => parseBatch({ ...form, [field]: value }, NOW), refusedOn(field), field);
  }
  assert.throws(() => parseBatch(null, NOW), ChangeError);
});

/** Stand-in that keeps what was written. */
function fakeDb({ saved = null as object | null, product = true, error = null as Error | null } = {}) {
  const calls: any = {};
  const write = async ({ data }: any) => {
    if (error) throw error;
    calls.data = data;
    return { id: "b1", ...data };
  };
  const db: any = {
    product: { findUnique: async () => (product ? { id: "p1" } : null) },
    batchTraceability: {
      create: write,
      update: write,
      findUnique: async () => saved,
      count: async () => 21,
      findMany: async (args: any) => ((calls.find = args), []),
    },
  };
  return { db, calls };
}

test("a new batch records when it was checked", async () => {
  const { db, calls } = fakeDb();
  await createBatch(db, form, NOW);
  assert.equal(calls.data.isVerified, undefined);
  assert.equal(calls.data.verifiedAt, null);
  assert.deepEqual([calls.data.images, calls.data.pickedBy, calls.data.certifications], [[], [], []]);

  await createBatch(db, { ...form, isVerified: true }, NOW);
  assert.equal(calls.data.verifiedAt, NOW);
});

test("the check date is set, kept and cleared", async () => {
  for (const [saved, isVerified, expected] of [
    [{ isVerified: false, verifiedAt: null }, true, NOW],
    [{ isVerified: true, verifiedAt: EARLIER }, true, EARLIER],
    [{ isVerified: true, verifiedAt: EARLIER }, false, null],
  ] as const) {
    const { db, calls } = fakeDb({ saved });
    await updateBatch(db, "b1", { ...form, isVerified }, NOW);
    assert.equal(calls.data.verifiedAt, expected);
    // Not on the form, so never touched.
    assert.ok(!("certifications" in calls.data) && !("images" in calls.data));
  }
});

test("duplicate codes, unknown products and missing batches are explained", async () => {
  const known = (code: string) => new Prisma.PrismaClientKnownRequestError(code, { code, clientVersion: "test" });
  const saved = { isVerified: false, verifiedAt: null };
  await assert.rejects(createBatch(fakeDb({ error: known("P2002") }).db, form, NOW), refusedOn("batchCode", 409));
  await assert.rejects(createBatch(fakeDb({ product: false }).db, form, NOW), refusedOn("productId"));
  await assert.rejects(updateBatch(fakeDb({ saved, product: false }).db, "b1", form, NOW), refusedOn("productId"));
  await assert.rejects(updateBatch(fakeDb().db, "b1", form, NOW), (error: ChangeError) => error.status === 404);
});

test("the list is paged, newest harvest first, and bad filters are refused", async () => {
  const { db, calls } = fakeDb();
  const page = await loadBatchPage(db, parseBatchSearch(new URLSearchParams("productId=p1&q=test-20&page=2")));
  assert.deepEqual([page.total, page.page, page.pageSize], [21, 2, 20]);
  assert.deepEqual(calls.find.where, { productId: "p1", batchCode: { contains: "TEST-20" } });
  assert.deepEqual(calls.find.orderBy, [{ harvestDate: "desc" }, { id: "desc" }]);
  assert.equal(calls.find.skip, 20);
  for (const query of ["q=a%25", "productId=a%20b", "page=0"]) {
    assert.throws(() => parseBatchSearch(new URLSearchParams(query)), SearchError, query);
  }
});

test("a batch saved from the form is found by the public lookup", async () => {
  const { db, calls } = fakeDb();
  await createBatch(db, form, NOW);

  // The route picks this up instead of opening a database.
  (globalThis as any).prisma = {
    batchTraceability: {
      findUnique: async ({ where }: any) =>
        where.batchCode === calls.data.batchCode ? { ...calls.data, product: { name: "Test Apple", variety: "GOLDEN_DELICIOUS" } } : null,
    },
  };
  const { GET } = await import("../app/api/traceability/route");
  const response = await GET(new NextRequest("http://localhost/api/traceability?batchCode=%20Test-2026-a1"));
  assert.equal(response.status, 200);
  const found = await response.json();
  assert.equal(found.batchCode, "TEST-2026-A1");
  assert.equal(found.productVariety, "Golden Delicious");
});
