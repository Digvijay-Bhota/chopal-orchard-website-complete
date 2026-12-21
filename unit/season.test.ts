import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonState } from "../lib/season";

const harvest = { isPreOrder: false, harvestStart: "2025-08-15", harvestEnd: "2025-10-20" };

test("open only between the harvest dates, including the last day", () => {
  assert.equal(seasonState(harvest, new Date("2025-08-14T12:00:00Z")), "closed");
  assert.equal(seasonState(harvest, new Date("2025-10-20T18:00:00Z")), "open");
  assert.equal(seasonState(harvest, new Date("2025-10-21T01:00:00Z")), "closed");
});

test("pre-orders follow their own window, before harvest", () => {
  const p = { ...harvest, isPreOrder: true, preOrderOpens: "2025-07-01", preOrderCloses: "2025-08-10" };
  assert.equal(seasonState(p, new Date("2025-06-30T00:00:00Z")), "closed");
  assert.equal(seasonState(p, new Date("2025-07-15T00:00:00Z")), "preorder");
  assert.equal(seasonState(p, new Date("2025-08-12T00:00:00Z")), "closed");
});

test("no dates means open", () => {
  assert.equal(seasonState({ isPreOrder: false }), "open");
});
