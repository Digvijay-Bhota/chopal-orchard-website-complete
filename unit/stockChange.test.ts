import { test } from "node:test";
import assert from "node:assert/strict";
import { stockChange } from "../lib/stockChange";

test("an untouched stock value is not sent", () => {
  assert.deepEqual(stockChange("100", 100), {});
  assert.deepEqual(stockChange("100.00", "100"), {});
});

test("a changed stock value is sent", () => {
  assert.deepEqual(stockChange("80", 100), { stockKg: 80 });
  assert.deepEqual(stockChange("0", 100), { stockKg: 0 });
});
