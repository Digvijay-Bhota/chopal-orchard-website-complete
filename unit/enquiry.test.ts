import { test } from "node:test";
import assert from "node:assert/strict";
import { AppleVariety } from "@prisma/client";
import { varietyName } from "../lib/enquiry";

test("every stored variety has a readable name", () => {
  assert.equal(varietyName("GOLDEN_DELICIOUS"), "Golden Delicious");
  for (const variety of Object.values(AppleVariety)) {
    assert.match(varietyName(variety), /^[A-Z][a-z]+( [A-Z][a-z]+)*$/, variety);
  }
});
