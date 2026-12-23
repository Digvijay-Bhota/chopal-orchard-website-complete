import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AppleVariety } from "@prisma/client";
import { submitEnquiry } from "../lib/wholesale";

const NOW = new Date("2026-12-23T10:00:00Z");

/** Records what is saved. The first `clashes` numbers are already taken. */
function fakeDb(clashes = 0) {
  const saved: any[] = [];
  let tries = 0;
  const db: any = {
    b2BInquiry: {
      async create({ data }: any) {
        tries++;
        if (clashes-- > 0) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        saved.push(data);
        return { id: "e1", inquiryNumber: data.inquiryNumber };
      },
    },
  };
  return { db, saved, tries: () => tries };
}

const valid = {
  companyName: "Sample Company",
  contactName: "Test Contact",
  email: "trade@example.test",
  phone: "9000000000",
  businessType: "EXPORTER",
  annualVolumeKg: 5000,
  varieties: ["ROYAL_DELICIOUS"],
  deliveryCity: "Testville",
  deliveryState: "Test State",
  deliveryPincode: "110001",
};

async function send(db: any, body: object | string) {
  const ids: string[] = [];
  const response = await submitEnquiry(
    db,
    new Request("http://localhost/api/b2b", {
      method: "POST",
      headers: { "x-real-ip": randomUUID() },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    (id) => ids.push(id),
    NOW
  );
  return { status: response.status, body: (await response.json()) as any, ids };
}

test("an enquiry is saved and only its number comes back", async () => {
  const { db, saved } = fakeDb();
  const { status, body, ids } = await send(db, { ...valid, companyName: "  Sample Company  ", status: "APPROVED" });
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(body), ["inquiryNumber"]);
  assert.match(body.inquiryNumber, /^CHP-B2B-\d{6}$/);
  assert.deepEqual(ids, ["e1"]);
  assert.equal(saved[0].companyName, "Sample Company");
  assert.equal(saved[0].status, undefined);
  assert.equal(saved[0].startDate, NOW);
  assert.equal(saved[0].contractMonths, 12);
  assert.equal(saved[0].designation, null);
});

test("a chosen start date is kept", async () => {
  const { db, saved } = fakeDb();
  assert.equal((await send(db, { ...valid, startDate: "2027-02-28" })).status, 201);
  assert.deepEqual(saved[0].startDate, new Date("2027-02-28T00:00:00Z"));
});

test("unreadable, overlong or impossible input is refused with 400", async () => {
  const bad: (object | string)[] = [
    "not json",
    "null",
    { ...valid, startDate: "2027-02-30" },
    { ...valid, startDate: "soon" },
    { ...valid, companyName: "x".repeat(151) },
    { ...valid, contactName: "x".repeat(101) },
    { ...valid, email: `${"x".repeat(250)}@example.test` },
    { ...valid, phone: "9".repeat(26) },
    { ...valid, designation: "x".repeat(101) },
    { ...valid, deliveryCity: "x".repeat(101) },
    { ...valid, deliveryState: "x".repeat(101) },
    { ...valid, deliveryPincode: "1".repeat(11) },
    { ...valid, deliveryFrequency: "x".repeat(51) },
    { ...valid, specialRequirements: "x".repeat(2001) },
    { ...valid, annualVolumeKg: 1e12 },
    { ...valid, targetPrice: 1e9 },
    { ...valid, contractMonths: 1.5 },
    { ...valid, varieties: [] },
    { ...valid, varieties: Array(Object.keys(AppleVariety).length + 1).fill("FUJI") },
  ];
  for (const body of bad) {
    const { db, saved } = fakeDb();
    const answer = await send(db, body);
    assert.equal(answer.status, 400, JSON.stringify(body));
    assert.equal(typeof answer.body.error, "string");
    assert.equal(saved.length + answer.ids.length, 0);
  }
});

test("a taken number is picked again, but only five times", async () => {
  const once = fakeDb(1);
  assert.equal((await send(once.db, valid)).status, 201);
  assert.equal(once.tries(), 2);

  mock.method(console, "error", () => {});
  const always = fakeDb(Infinity);
  const answer = await send(always.db, valid);
  mock.restoreAll();
  assert.equal(answer.status, 500);
  assert.equal(always.tries(), 5);
  assert.deepEqual(answer.ids, []);
});
