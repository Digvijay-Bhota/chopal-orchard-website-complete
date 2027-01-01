import { test } from "node:test";
import assert from "node:assert/strict";
import { jsonLd } from "../lib/jsonLd";
import { SHARE_IMAGE } from "../lib/pageMetadata";
import { boxAvailability, productJsonLd, productMetadata } from "../lib/productSeo";
import { findShopProduct, sitemapEntries, type ShopProduct } from "../lib/shopProducts";

const apple: ShopProduct = {
  id: "p1",
  slug: "test-apple",
  name: "Test Apple",
  variety: "FUJI",
  tagline: "Test tagline",
  description: "Test description",
  shortDesc: "Test short",
  pricePerKg: 99.99,
  comparePrice: null,
  stockKg: 100,
  isAvailable: true,
  isPreOrder: false,
  preOrderOpens: null,
  preOrderCloses: null,
  harvestStart: null,
  harvestEnd: null,
  images: [],
  seoTitle: null,
  seoDescription: null,
};

const both = (changes: Partial<ShopProduct>) => [5, 10].map((kg) => boxAvailability({ ...apple, ...changes }, kg));

test("availability follows stock, the on/off switch and the season", () => {
  assert.deepEqual(both({}), ["InStock", "InStock"]);
  assert.deepEqual(both({ stockKg: 7 }), ["InStock", "OutOfStock"]);
  assert.deepEqual(both({ stockKg: 4 }), ["OutOfStock", "OutOfStock"]);
  assert.deepEqual(both({ isAvailable: false }), ["OutOfStock", "OutOfStock"]);
  assert.deepEqual(both({ harvestEnd: "2020-10-01" }), ["OutOfStock", "OutOfStock"]);
  assert.deepEqual(both({ isPreOrder: true }), ["PreOrder", "PreOrder"]);
});

test("structured data prices each box and uses only https photos", () => {
  const data = productJsonLd({ ...apple, images: ["http://example.test/a.jpg", "https://example.test/b.jpg"] });
  assert.deepEqual(data.image, ["https://example.test/b.jpg"]);
  assert.equal(data.url, "https://chopal.pahadiroots.com.de/apples/test-apple");
  assert.deepEqual(
    data.offers.map((offer) => offer.price),
    [499.95, 999.9]
  );
  assert.ok(!("image" in productJsonLd(apple)));
});

test("structured data states a rating only for approved reviews", () => {
  for (const reviews of [null, { count: 0, average: 0 }]) {
    assert.ok(!("aggregateRating" in productJsonLd(apple, reviews)));
  }
  const data = productJsonLd(apple, { count: 3, average: 13 / 3 });
  assert.deepEqual(data.aggregateRating, {
    "@type": "AggregateRating",
    ratingValue: 4.3,
    reviewCount: 3,
    bestRating: 5,
    worstRating: 1,
  });
  assert.ok(!("review" in data));
});

test("text in structured data cannot close the script tag", () => {
  const data = { description: "</script><script>alert(1)</script> <!--" };
  assert.ok(!jsonLd(data).includes("<"));
  assert.deepEqual(JSON.parse(jsonLd(data)), data);
});

test("metadata falls back to the name and short description", () => {
  const plain = productMetadata(apple);
  assert.equal(plain.title, "Test Apple");
  assert.equal(plain.description, "Test short");
  assert.equal(plain.alternates?.canonical, "/apples/test-apple");
  // With no photo of its own, the site's share picture.
  assert.deepEqual((plain.openGraph as any).images, [SHARE_IMAGE]);
  assert.equal(productMetadata({ ...apple, seoTitle: "  ", seoDescription: "" }).title, "Test Apple");

  const custom = productMetadata({
    ...apple,
    seoTitle: "Fuji apples | Chopal Apple Orchard",
    seoDescription: "Test SEO",
    images: ["https://example.test/b.jpg"],
  });
  assert.deepEqual(custom.title, { absolute: "Fuji apples | Chopal Apple Orchard" });
  assert.equal(custom.description, "Test SEO");
  assert.deepEqual((custom.openGraph as any).images, ["https://example.test/b.jpg"]);
});

test("a product is read as plain numbers and text", async () => {
  const row = {
    ...apple,
    pricePerKg: "99.99",
    comparePrice: "120.00",
    stockKg: "100.00",
    harvestStart: new Date("2026-08-01"),
  };
  const db: any = { product: { findUnique: async () => row } };
  const product = await findShopProduct(db, "test-apple");
  assert.equal(product?.pricePerKg, 99.99);
  assert.equal(product?.comparePrice, 120);
  assert.equal(product?.stockKg, 100);
  assert.equal(product?.harvestStart, "2026-08-01T00:00:00.000Z");
});

test("a bad slug never reaches the database, and a failure is not 'not found'", async () => {
  let queries = 0;
  const db: any = {
    product: {
      findUnique: async () => {
        queries++;
        throw new Error("down");
      },
    },
  };
  assert.equal(await findShopProduct(db, "../secret"), null);
  assert.equal(await findShopProduct(db, "Upper"), null);
  assert.equal(queries, 0);
  await assert.rejects(findShopProduct(db, "test-apple"), /down/);
});

test("the sitemap lists products on sale, without a last-changed date", async () => {
  let where: unknown;
  const db: any = {
    product: {
      findMany: async (args: any) => {
        where = args.where;
        return [{ slug: "test-apple" }, { slug: "Bad Slug" }];
      },
    },
  };
  const entries = await sitemapEntries(db);
  assert.deepEqual(where, { isAvailable: true });
  assert.deepEqual(entries, [
    { url: "https://chopal.pahadiroots.com.de" },
    { url: "https://chopal.pahadiroots.com.de/track" },
    { url: "https://chopal.pahadiroots.com.de/apples/test-apple" },
  ]);
});

test("the sitemap still has the fixed pages when the database fails", async (t) => {
  t.mock.method(console, "error", () => {});
  const db: any = {
    product: {
      findMany: async () => {
        throw new Error("down");
      },
    },
  };
  assert.equal((await sitemapEntries(db)).length, 2);
});
