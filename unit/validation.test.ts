import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBatch } from "../lib/batchInput";
import { productChanges, productInput } from "../lib/productInput";

// Inputs that a newer zod reads differently unless the rules are written with care.

const product = {
  slug: "test-apple",
  name: "Test Apple",
  variety: "ROYAL_DELICIOUS",
  tagline: "Test only",
  description: "Test only",
  shortDesc: "Test only",
  pricePerKg: 100,
  stockKg: 10,
};

const problem = (images: string[]) => productInput.safeParse({ ...product, images }).error?.issues[0].message;

test("photo links are checked as typed, and kept as typed", () => {
  assert.equal(problem(["not a link"]), "Invalid url");
  for (const link of [" https://a.test/1.jpg", "\thttps://a.test/1.jpg", "http://a.test/1.jpg"]) {
    assert.equal(problem([link]), "Image link must start with https://", JSON.stringify(link));
  }
  const images = ["https://a.test/a photo.jpg "];
  assert.deepEqual(productInput.parse({ ...product, images }).images, images);
});

test("an edit changes only the fields it sends", () => {
  assert.deepEqual(productChanges.parse({ name: "New name" }), { name: "New name" });
  assert.deepEqual(productChanges.parse({ harvestStart: "" }), { harvestStart: null });
  assert.deepEqual(productInput.parse(product), product);
});

test("a batch form that is not an object, or lacks a number, says what is wrong", () => {
  const now = new Date("2026-12-23T00:00:00Z");
  assert.throws(() => parseBatch(null, now), { message: "Invalid batch details" });
  const form = { batchCode: "TEST-1", productId: "p1", harvestDate: "2026-09-10", treeBlock: "A", farmerName: "Sample" };
  assert.throws(() => parseBatch(form, now), { message: "Altitude is required" });
  assert.throws(() => parseBatch({ ...form, altitudeMeters: "2000" }, now), {
    message: "Altitude must be a whole number from 1 to 9000",
  });
});
