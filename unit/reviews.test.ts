import { test } from "node:test";
import assert from "node:assert/strict";
import { starCount } from "../components/Rating";
import { ChangeError } from "../lib/adminRecords";
import { SearchError } from "../lib/orderSearch";
import { cleanText } from "../lib/reviewFields";
import {
  changeReview,
  deleteReview,
  loadProductReviews,
  loadReviewPage,
  parseReviewSearch,
  reviewId,
  submitReview,
} from "../lib/reviews";
import { trackOrder } from "../lib/track";

const paid = {
  id: "order-1",
  status: "PROCESSING",
  paymentStatus: "COMPLETED",
  shippingPhone: "+91 90000 00000",
  guestPhone: "090000-11111",
  items: [{ productId: "product-1", product: { slug: "sample-apple" } }],
};

/** Records what is created, and refuses a repeated id as the database would. */
function fakeDb(order: object | null = paid) {
  const created: any[] = [];
  const db: any = {
    order: { findUnique: async () => order },
    review: {
      create: async ({ data }: any) => {
        if (created.some((review) => review.id === data.id)) throw Object.assign(new Error("Unique"), { code: "P2002" });
        created.push(data);
        return { id: data.id };
      },
    },
  };
  return { db, created };
}

// Each request gets its own order number and address, so the limits do not mix.
let next = 0;
const form = (change: object = {}) => ({
  productSlug: "sample-apple",
  orderNumber: `CHP-ORD-R${++next}`,
  phone: "9000000000",
  rating: 4,
  title: "Sample title",
  body: "Sample review text.",
  ...change,
});

const ask = (body: unknown, ip = `review-${next}`, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/reviews", {
    method: "POST",
    headers: { "x-real-ip": ip, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function send(db: any, change: object = {}) {
  const res = await submitReview(db, ask(form(change)));
  assert.equal(res.headers.get("cache-control"), "no-store");
  return { status: res.status, body: await res.json() };
}

test("a paid order saves a verified review that is not on the site yet", async () => {
  const { db, created } = fakeDb();
  assert.deepEqual(await send(db), { status: 201, body: { saved: true } });
  assert.deepEqual(created, [
    {
      id: reviewId("order-1", "product-1"),
      productId: "product-1",
      rating: 4,
      title: "Sample title",
      body: "Sample review text.",
      isVerified: true,
      isFeatured: false,
    },
  ]);
});

test("every refusal about the order gives the same answer", async () => {
  const answers = await Promise.all([
    send(fakeDb(null).db),
    send(fakeDb().db, { phone: "9111111111" }),
    send(fakeDb({ ...paid, paymentStatus: "PENDING" }).db),
    send(fakeDb({ ...paid, paymentStatus: "REFUNDED" }).db),
    send(fakeDb({ ...paid, status: "CANCELLED" }).db),
    send(fakeDb({ ...paid, status: "REFUNDED" }).db),
    send(fakeDb().db, { productSlug: "another-apple" }),
  ]);
  for (const answer of answers) {
    assert.equal(answer.status, 404);
    assert.deepEqual(answer.body, answers[0].body);
  }
});

test("either stored phone works, however it is typed", async () => {
  for (const phone of ["9000000000", "+91 90000-00000", "09000000000", "(+91) 90000 11111"]) {
    assert.equal((await send(fakeDb().db, { phone })).status, 201, phone);
  }
});

test("a lower case order number with spaces around it is accepted", async () => {
  assert.equal((await send(fakeDb().db, { orderNumber: " chp-ord-lower " })).status, 201);
});

test("fields a buyer may not set are ignored", async () => {
  const { db, created } = fakeDb();
  await send(db, { isVerified: false, isFeatured: true, images: ["x"], userId: "u", id: "mine", productId: "other" });
  assert.deepEqual(Object.keys(created[0]), ["id", "productId", "rating", "title", "body", "isVerified", "isFeatured"]);
  assert.equal(created[0].id, reviewId("order-1", "product-1"));
  assert.equal(created[0].isFeatured, false);
});

test("the rating, lengths and types are checked before the order is looked up", async () => {
  const db: any = { order: { findUnique: async () => assert.fail("looked up") } };
  const bad = [
    { rating: 0 },
    { rating: 6 },
    { rating: 4.5 },
    { rating: "4" },
    { body: "too short" },
    { body: "   padded   " },
    { body: "a".repeat(1001) },
    { body: 1234567890 },
    { title: "a".repeat(81) },
    { title: null },
    { productSlug: "../x" },
    { orderNumber: "no" },
    { phone: "12345" },
    { phone: 9000000000 },
  ];
  for (const change of bad) assert.equal((await send(db, change)).status, 400, JSON.stringify(change));
  for (const text of ["not json", "null", "[]"]) {
    assert.equal((await submitReview(db, ask(text, "bad-json"))).status, 400, text);
  }
});

test("the longest allowed text and no title are fine", async () => {
  const { db, created } = fakeDb();
  assert.equal((await send(db, { body: "a".repeat(1000), title: undefined })).status, 201);
  assert.equal(created[0].title, null);
  assert.equal((await send(fakeDb().db, { title: "a".repeat(80), body: "a".repeat(10) })).status, 201);
});

test("an oversized request is refused", async () => {
  const long = JSON.stringify(form({ extra: "a".repeat(20_000) }));
  assert.equal((await submitReview(fakeDb().db, ask(long, "big-1"))).status, 413);
  const declared = ask(form(), "big-2", { "content-length": "20000" });
  assert.equal((await submitReview(fakeDb().db, declared)).status, 413);
});

test("control characters are removed and new lines kept", async () => {
  assert.equal(cleanText(" a\u0000b\u0007c\r\nd\te\u007f\u009f "), "abc\nd e");
  const { db, created } = fakeDb();
  await send(db, { title: "Two\nlines\u0000", body: "<script>x</script>\r\nsecond line\u0008" });
  assert.equal(created[0].title, "Two lines");
  assert.equal(created[0].body, "<script>x</script>\nsecond line");
});

test("a second review for the same order and apple is refused", async () => {
  const { db, created } = fakeDb();
  const statuses = await Promise.all([send(db), send(db)]);
  assert.deepEqual(statuses.map((answer) => answer.status).sort(), [201, 409]);
  assert.equal(statuses.find((answer) => answer.status === 409)!.body.error, "You have already reviewed this apple for this order.");
  assert.equal(created.length, 1);
});

test("the id depends only on the order and the apple", () => {
  assert.match(reviewId("o", "p"), /^rv_[0-9a-f]{32}$/);
  assert.equal(reviewId("o", "p"), reviewId("o", "p"));
  assert.notEqual(reviewId("o", "p"), reviewId("o", "q"));
  assert.notEqual(reviewId("o", "p"), reviewId("n", "p"));
});

test("a failure is logged without the order number or phone", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const db: any = {
    order: {
      findUnique: async () => {
        throw new Error("Failed for CHP-ORD-SECRET and 9000000000");
      },
    },
  };
  assert.equal((await send(db, { orderNumber: "CHP-ORD-SECRET" })).status, 500);
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /SECRET|9000000000/);
});

test("one address is limited", async () => {
  for (let i = 0; i < 10; i++) await submitReview(fakeDb(null).db, ask(form(), "same-address"));
  assert.equal((await submitReview(fakeDb().db, ask(form(), "same-address"))).status, 429);
});

test("one order is limited across addresses", async () => {
  for (let i = 0; i < 10; i++) await send(fakeDb().db, { orderNumber: "CHP-ORD-RSAME", phone: "9111111111" });
  assert.equal((await send(fakeDb().db, { orderNumber: "CHP-ORD-RSAME" })).status, 429);
});

test("tracking and reviews share the count of guesses for an order", async () => {
  const track = () =>
    trackOrder(
      fakeDb(null).db,
      ask({ orderNumber: "CHP-ORD-SHARED", phone: "9111111111" }, `track-${++next}`)
    );
  for (let i = 0; i < 10; i++) assert.equal((await track()).status, 404);
  assert.equal((await send(fakeDb().db, { orderNumber: "CHP-ORD-SHARED" })).status, 429);
});

test("the product page asks only for approved reviews and gets no ids", async () => {
  const asked: any[] = [];
  const db: any = {
    review: {
      aggregate: async (args: any) => (asked.push(args), { _count: 25, _avg: { rating: 4.25 } }),
      findMany: async (args: any) => (asked.push(args), []),
    },
  };
  assert.deepEqual(await loadProductReviews(db, "product-1"), { count: 25, average: 4.25, reviews: [] });
  for (const args of asked) assert.deepEqual(args.where, { productId: "product-1", isFeatured: true });
  assert.equal(asked[1].take, 20);
  assert.deepEqual(Object.keys(asked[1].select), ["rating", "title", "body", "isVerified", "createdAt"]);
});

test("the admin filter and page are checked", async () => {
  const parse = (query: string) => parseReviewSearch(new URLSearchParams(query));
  assert.deepEqual(parse(""), { show: null, page: 1 });
  assert.deepEqual(parse("show=off&page=2"), { show: "off", page: 2 });
  assert.throws(() => parse("show=yes"), SearchError);
  assert.throws(() => parse("page=0"), SearchError);

  const asked: any[] = [];
  const db: any = {
    review: {
      count: async (args: any) => (asked.push(args), 0),
      findMany: async (args: any) => (asked.push(args), []),
    },
  };
  assert.deepEqual(await loadReviewPage(db, parse("show=off&page=2")), { items: [], total: 0, page: 2, pageSize: 20 });
  await loadReviewPage(db, parse("show=on"));
  await loadReviewPage(db, parse(""));
  assert.deepEqual(asked.filter((args) => !args.select).map((args) => args.where), [{ isFeatured: false }, { isFeatured: true }, {}]);
  assert.equal(asked[1].skip, 20);
});

test("the admin can only approve or hide, and a missing review is not found", async () => {
  const changes: any[] = [];
  const db: any = {
    review: {
      updateMany: async (args: any) => (changes.push(args), { count: args.where.id === "r1" ? 1 : 0 }),
      deleteMany: async (args: any) => ({ count: args.where.id === "r1" ? 1 : 0 }),
    },
  };
  assert.deepEqual(await changeReview(db, "r1", { isFeatured: true }), { id: "r1", isFeatured: true });
  assert.deepEqual(changes[0], { where: { id: "r1" }, data: { isFeatured: true } });
  for (const body of [null, {}, { isFeatured: "true" }, { isFeatured: true, isVerified: false }, { isVerified: true }]) {
    await assert.rejects(changeReview(db, "r1", body), SearchError, JSON.stringify(body));
  }
  assert.equal(changes.length, 1);

  const missing = (error: unknown) => error instanceof ChangeError && error.status === 404;
  await assert.rejects(changeReview(db, "r2", { isFeatured: false }), missing);
  assert.deepEqual(await deleteReview(db, "r1"), { id: "r1" });
  await assert.rejects(deleteReview(db, "r2"), missing);
});

test("a stored rating outside 1 to 5 still draws between no stars and five", () => {
  assert.deepEqual([-3, 0, 1, 5, 6, 1000].map(starCount), [0, 0, 1, 5, 5, 5]);
});
