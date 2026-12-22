import { Prisma, type PrismaClient } from "@prisma/client";
import { ChangeError } from "./adminRecords";
import { heldKg, lockProduct, TX_OPTIONS } from "./orders";
import { SearchError } from "./orderSearch";
import { MAX_STOCK_CHANGE_KG, MAX_STOCK_KG } from "./stockLimits";

type Db = Pick<PrismaClient, "$transaction">;

const notFound = () => new ChangeError("Product not found.", 404);

function readChange(body: unknown) {
  const { changeKg } = (body ?? {}) as { changeKg?: unknown };
  if (
    typeof changeKg !== "number" ||
    !changeKg ||
    !(Math.abs(changeKg) <= MAX_STOCK_CHANGE_KG) ||
    Math.round(changeKg * 100) / 100 !== changeKg
  ) {
    throw new SearchError(`Enter an amount up to ${MAX_STOCK_CHANGE_KG} kg, with at most 2 decimals.`);
  }
  return changeKg;
}

/** Adds to or takes from the stock as it is now, not as the admin last saw it. */
export async function adjustStock(db: Db, id: string, body: unknown, clock: () => Date = () => new Date()) {
  const changeKg = readChange(body);
  return db.$transaction(async (tx) => {
    await lockProduct(tx, id);
    const product = await tx.product.findUnique({ where: { id }, select: { stockKg: true } });
    if (!product) throw notFound();

    const stock = Number(product.stockKg);
    const next = Math.round((stock + changeKg) * 100) / 100;
    if (next < 0) {
      throw new ChangeError(`Only ${stock} kg is in stock, so you cannot remove ${-changeKg} kg.`, 409);
    }
    if (next > MAX_STOCK_KG) throw new ChangeError(`Stock cannot go above ${MAX_STOCK_KG} kg.`, 409);

    const saved = await tx.product.update({
      where: { id },
      data: { stockKg: { increment: changeKg } },
      select: { stockKg: true },
    });
    return { stockKg: Number(saved.stockKg), heldKg: await heldKg(tx, id, clock()) };
  }, TX_OPTIONS);
}

/** Deletes a product only if nothing refers to it. */
export async function deleteProduct(db: Db, id: string) {
  const inUse = () => new ChangeError("This product has orders, batches or reviews, so it cannot be deleted.", 409);
  try {
    await db.$transaction(async (tx) => {
      // The lock waits for any order or batch being added right now.
      await lockProduct(tx, id);
      const { count } = await tx.product.deleteMany({
        where: { id, orderItems: { none: {} }, batches: { none: {} }, reviews: { none: {} } },
      });
      if (count) return;
      if (!(await tx.product.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
      throw inUse();
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") throw inUse();
    throw error;
  }
  return { message: "Product deleted." };
}
