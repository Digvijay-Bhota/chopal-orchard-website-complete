import { Prisma, type PrismaClient } from "@prisma/client";
import { ChangeError } from "./adminRecords";
import { normalizeBatchCode, parseBatch } from "./batchInput";
import { PAGE_SIZE, parsePage, SearchError } from "./orderSearch";

type Db = Pick<PrismaClient, "batchTraceability" | "product">;

export function parseBatchSearch(params: URLSearchParams) {
  const productId = params.get("productId") ?? "";
  const q = normalizeBatchCode(params.get("q") ?? "");
  if (productId && !/^[\w-]{1,40}$/.test(productId)) throw new SearchError("Unknown product.");
  if (q && !/^[A-Z0-9-]{1,40}$/.test(q)) throw new SearchError("Batch codes only have letters, numbers and dashes.");
  return { productId, q, page: parsePage(params) };
}

const select = {
  id: true,
  batchCode: true,
  productId: true,
  harvestDate: true,
  treeBlock: true,
  farmerName: true,
  farmerNotes: true,
  altitudeMeters: true,
  pickedBy: true,
  packedDate: true,
  packedBy: true,
  coldStorageDays: true,
  images: true,
  isVerified: true,
  product: { select: { name: true } },
} satisfies Prisma.BatchTraceabilitySelect;

export async function loadBatchPage(db: Db, { productId, q, page }: ReturnType<typeof parseBatchSearch>) {
  const where: Prisma.BatchTraceabilityWhereInput = {
    ...(productId && { productId }),
    ...(q && { batchCode: { contains: q } }),
  };
  const [total, items] = await Promise.all([
    db.batchTraceability.count({ where }),
    db.batchTraceability.findMany({
      where,
      orderBy: [{ harvestDate: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select,
    }),
  ]);
  return { items, total, page, pageSize: PAGE_SIZE };
}

const unknownProduct = () => new ChangeError("That product no longer exists. Choose another.", 400, "productId");

async function checkProduct(db: Db, id: string) {
  if (!(await db.product.findUnique({ where: { id }, select: { id: true } }))) throw unknownProduct();
}

/** Turns the database's refusals into messages the admin can act on. */
async function write<T>(save: () => Promise<T>) {
  try {
    return await save();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        throw new ChangeError("That batch code is already used. Choose a different one.", 409, "batchCode");
      }
      if (error.code === "P2003") throw unknownProduct();
      if (error.code === "P2025") throw new ChangeError("Batch not found.", 404);
    }
    throw error;
  }
}

export async function createBatch(db: Db, body: unknown, now = new Date()) {
  const batch = parseBatch(body, now);
  await checkProduct(db, batch.productId);
  return write(() =>
    db.batchTraceability.create({
      data: {
        ...batch,
        pickedBy: batch.pickedBy ?? [],
        images: batch.images ?? [],
        certifications: [],
        verifiedAt: batch.isVerified ? now : null,
        // The types are loose because strict mode is off; parseBatch has checked every field.
      } as Prisma.BatchTraceabilityUncheckedCreateInput,
      select,
    })
  );
}

export async function updateBatch(db: Db, id: string, body: unknown, now = new Date()) {
  const batch = parseBatch(body, now);
  const saved = await db.batchTraceability.findUnique({
    where: { id },
    select: { isVerified: true, verifiedAt: true },
  });
  if (!saved) throw new ChangeError("Batch not found.", 404);
  await checkProduct(db, batch.productId);

  // The date of the check stays while the box stays ticked.
  let verifiedAt: Date | null | undefined;
  if (batch.isVerified === true) verifiedAt = (saved.isVerified && saved.verifiedAt) || now;
  if (batch.isVerified === false) verifiedAt = null;

  return write(() => db.batchTraceability.update({ where: { id }, data: { ...batch, verifiedAt }, select }));
}
