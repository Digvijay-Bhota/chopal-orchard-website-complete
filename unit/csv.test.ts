import { test } from "node:test";
import assert from "node:assert/strict";
import { ordersCsv, toCsv } from "../lib/csv";

/** One row without the byte order mark and line ending. */
const row = (...values: (string | number)[]) => toCsv([values]).slice(1, -2);

test("the file starts with a byte order mark and ends lines with CRLF", () => {
  assert.equal(toCsv([["a"], ["b"]]), '\uFEFF"a"\r\n"b"\r\n');
});

test("quotes, commas and newlines stay inside their cell", () => {
  assert.equal(row('He said "hi"', "a,b", "one\ntwo", ""), '"He said ""hi""","a,b","one\ntwo",""');
});

test("text that a spreadsheet would run is marked as text", () => {
  for (const value of ["=1+1", "+91 90000", "-2", "@SUM(A1)", "  =1", " \t@x", "\ttab", "\rreturn", "\nline"]) {
    assert.equal(row(value), `"'${value}"`, JSON.stringify(value));
  }
  assert.equal(row('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
});

test("ordinary text and real numbers are left alone", () => {
  assert.equal(row("a=b", "Flat 2-B", "me@example.com"), '"a=b","Flat 2-B","me@example.com"');
  assert.equal(row(1200, -5, 0.5), "1200,-5,0.5");
});

test("an order becomes one row, without internal fields", () => {
  const order: any = {
    orderNumber: "CHP-TEST-1",
    createdAt: new Date("2026-12-21T18:30:00Z"),
    guestName: "Buyer",
    guestEmail: null,
    guestPhone: null,
    shippingName: "=Receiver",
    shippingAddress: "1 Test Road, Block A",
    shippingCity: "Testville",
    shippingState: "Test State",
    shippingPincode: "110001",
    shippingPhone: "+91 90000 00000",
    total: "1200.50",
    refunds: [
      { amount: "0.10", extraPayment: false },
      { amount: "0.20", extraPayment: false },
      // A second payment's refund is not out of the total.
      { amount: "1200.50", extraPayment: true },
    ],
    paymentStatus: "COMPLETED",
    status: "PACKED",
    refundRequired: false,
    trackingNumber: null,
    user: { email: "account@example.com" },
    items: [
      { quantityKg: "10.00", product: { name: "Royal Delicious" } },
      { quantityKg: "0.10", product: { name: "Fuji" } },
      { quantityKg: "0.20", product: { name: "Fuji" } },
    ],
    notes: "internal",
    paymentId: "secret-id",
  };
  const [headings, line] = ordersCsv([order]).slice(1).split("\r\n");
  assert.equal(headings.split(",").length, 17);
  assert.match(headings, /"Total","Refunded","Payment status"/);
  assert.equal(
    line,
    '"CHP-TEST-1","2026-12-22 00:00","\'=Receiver","\'+91 90000 00000","account@example.com","1 Test Road, Block A",' +
      '"Testville","Test State","110001","Royal Delicious 10 kg; Fuji 0.1 kg; Fuji 0.2 kg",10.3,1200.5,0.3,' +
      '"COMPLETED","Packed","No",""'
  );
});
