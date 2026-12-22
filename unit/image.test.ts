import { test } from "node:test";
import assert from "node:assert/strict";
import { sizedImage } from "../lib/image";

test("known hosts get a sized copy, others are untouched", () => {
  assert.equal(
    sizedImage("https://res.cloudinary.com/demo/image/upload/v1/a.jpg", 600),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_600/v1/a.jpg"
  );
  assert.match(sizedImage("https://images.unsplash.com/photo-1?w=3000", 600), /w=600/);
  assert.equal(sizedImage("https://example.com/a.jpg", 600), "https://example.com/a.jpg");
  assert.equal(sizedImage("not a url", 600), "not a url");
});
