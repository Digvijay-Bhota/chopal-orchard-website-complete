import { test } from "node:test";
import assert from "node:assert/strict";
import { changedImages } from "../components/admin/PhotoPreview";
import { Prisma } from "@prisma/client";
import { orderStatus, type Product } from "../components/shop/types";
import { ChangeError } from "../lib/adminRecords";
import { SearchError } from "../lib/orderSearch";
import { adjustStock, deleteProduct } from "../lib/productChanges";
import { productChanges } from "../lib/productInput";
import { slugify } from "../lib/slug";

/** Stand-in for one product that records the order of calls. */
function fakeDb({ stock = 100 as number | null, held = 0, deleted = 1, deleteError = null as Error | null } = {}) {
  const calls: string[] = [];
  const args: any = {};
  const tx: any = {
    $queryRaw: async () => (calls.push("lock"), []),
    product: {
      findUnique: async () => (calls.push("read"), stock === null ? null : { id: "p1", stockKg: String(stock) }),
      update: async (input: any) => {
        calls.push("update");
        args.update = input;
        return { stockKg: stock! + input.data.stockKg.increment };
      },
      deleteMany: async (input: any) => {
        calls.push("delete");
        args.delete = input;
        if (deleteError) throw deleteError;
        return { count: deleted };
      },
    },
    orderItem: { aggregate: async () => ({ _sum: { quantityKg: held } }) },
  };
  const db: any = { $transaction: async (work: (t: any) => unknown) => work(tx) };
  return { db, calls, args };
}

const refused = (status: number, message?: RegExp) => (error: ChangeError) =>
  error instanceof ChangeError && error.status === status && (!message || message.test(error.message));

test("stock is added with the row locked before it is read", async () => {
  const { db, calls, args } = fakeDb();
  assert.deepEqual(await adjustStock(db, "p1", { changeKg: 25.5 }), { stockKg: 125.5, heldKg: 0 });
  assert.deepEqual(calls, ["lock", "read", "update"]);
  assert.deepEqual(args.update.data, { stockKg: { increment: 25.5 } });
});

test("stock can be removed, down to zero", async () => {
  assert.equal((await adjustStock(fakeDb().db, "p1", { changeKg: -20 })).stockKg, 80);
  assert.equal((await adjustStock(fakeDb().db, "p1", { changeKg: -100 })).stockKg, 0);
});

test("stock cannot go below zero, and the current figure is given", async () => {
  const { db, calls } = fakeDb({ stock: 30 });
  await assert.rejects(adjustStock(db, "p1", { changeKg: -30.01 }), refused(409, /Only 30 kg/));
  assert.ok(!calls.includes("update"));
});

test("a missing product and bad amounts change nothing", async () => {
  await assert.rejects(adjustStock(fakeDb({ stock: null }).db, "p1", { changeKg: 1 }), refused(404));
  const { db, calls } = fakeDb();
  for (const body of [null, {}, { changeKg: "5" }, { changeKg: 0 }, { changeKg: 1.005 }, { changeKg: 10001 }, { changeKg: NaN }]) {
    await assert.rejects(adjustStock(db, "p1", body), SearchError, JSON.stringify(body));
  }
  assert.deepEqual(calls, []);
});

test("removing below what unpaid orders hold is saved and reported", async () => {
  const result = await adjustStock(fakeDb({ held: 30 }).db, "p1", { changeKg: -80 });
  assert.deepEqual(result, { stockKg: 20, heldKg: 30 });
});

test("an edit cannot set the stock", () => {
  assert.deepEqual(productChanges.parse({ id: "p1", stockKg: 5, isAvailable: false }), { isAvailable: false });
});

test("a product is deleted only when nothing refers to it", async () => {
  const { db, calls, args } = fakeDb();
  assert.deepEqual(await deleteProduct(db, "p1"), { message: "Product deleted." });
  assert.deepEqual(calls, ["lock", "delete"]);
  assert.deepEqual(args.delete.where, { id: "p1", orderItems: { none: {} }, batches: { none: {} }, reviews: { none: {} } });
});

test("a refused delete is 409, a missing product 404", async () => {
  await assert.rejects(deleteProduct(fakeDb({ deleted: 0 }).db, "p1"), refused(409));
  await assert.rejects(deleteProduct(fakeDb({ deleted: 0, stock: null }).db, "p1"), refused(404));
  const foreignKey = new Prisma.PrismaClientKnownRequestError("in use", { code: "P2003", clientVersion: "test" });
  await assert.rejects(deleteProduct(fakeDb({ deleteError: foreignKey }).db, "p1"), refused(409));
});

test("a product that is off takes no orders, pre-order or not", () => {
  const product = { isAvailable: false, isPreOrder: true, stockKg: 100 } as Product;
  assert.equal(orderStatus(product).canOrder, false);
  assert.equal(orderStatus({ ...product, isAvailable: true }).canOrder, true);
});

test("a slug is made from the name", () => {
  assert.equal(slugify("  Royal Apple (Grade A) "), "royal-apple-grade-a");
  assert.equal(slugify("Crème Fuji 5kg!"), "creme-fuji-5kg");
  assert.equal(slugify("—"), "");
});

test("changing or clearing the photo link keeps the other photos", () => {
  const saved = ["https://a.test/1.jpg", "https://a.test/2.jpg"];
  assert.equal(changedImages(saved[0], saved), undefined);
  assert.deepEqual(changedImages("https://a.test/new.jpg", saved), ["https://a.test/new.jpg", saved[1]]);
  assert.deepEqual(changedImages("", saved), [saved[1]]);
  assert.deepEqual(changedImages("https://a.test/new.jpg"), ["https://a.test/new.jpg"]);
});
