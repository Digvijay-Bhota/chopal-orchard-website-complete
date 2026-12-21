import { test } from "node:test";
import assert from "node:assert/strict";
import { allow } from "../lib/rateLimit";

test("blocks after the limit, per key", async () => {
  assert.equal(await allow("t:a", 2, 60), true);
  assert.equal(await allow("t:a", 2, 60), true);
  assert.equal(await allow("t:a", 2, 60), false);
  assert.equal(await allow("t:b", 2, 60), true);
});
