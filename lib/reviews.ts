/** Customer reviews. A new one is not on the site until an admin approves it. `db` is passed in so tests can use a fake. */

import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { ChangeError } from "./adminRecords";
import { allowOrderGuess, phoneMatches, privateReply, readOrderNumber, readPhone, tooMany } from "./orderProof";
import { PAGE_SIZE, parsePage, SearchError } from "./orderSearch";
import { allow, clientIp } from "./rateLimit";
import { cleanText, cleanTitle, reviewErrors } from "./reviewFields";
import { SLUG } from "./slug";

/** Far more than the form can send. */
const MAX_REQUEST = 10_000;

/** One answer for every reason, so nothing about an order leaks. */
const NO_ORDER = "We could not find a paid order for this apple with that order number and phone.";

/** The same order and apple always give the same id, so the database refuses a second review. */
export const reviewId = (orderId: string, productId: string) =>
  `rv_${createHash("sha256").update(`${orderId}:${productId}`).digest("hex").slice(0, 32)}`;

/** Takes only the fields a buyer may set. Returns a message if one is not usable. */
function readReview(input: unknown) {
  const { productSlug, orderNumber, phone, rating, title = "", body } = (input ?? {}) as Record<string, unknown>;
  if (typeof productSlug !== "string" || !SLUG.test(productSlug) || typeof title !== "string" || typeof body !== "string") {
    return "The review could not be read.";
  }
  const [problem] = Object.values(reviewErrors(rating, title, body));
  if (problem) return problem;
  const proof = { orderNumber: readOrderNumber(orderNumber), phone: readPhone(phone) };
  if (!proof.orderNumber || !proof.phone) return "Enter your order number and the phone number used for the order.";
  return {
    productSlug,
    orderNumber: proof.orderNumber,
    phone: proof.phone,
    rating: rating as number,
    title: cleanTitle(title) || null,
    body: cleanText(body),
  };
}

export async function submitReview(db: Pick<PrismaClient, "order" | "review">, request: Request) {
  if (!(await allow(`review-ip:${clientIp(request)}`, 10, 15 * 60))) return tooMany();

  const tooLarge = () => privateReply({ error: "That is too long to send." }, 413);
  if (Number(request.headers.get("content-length")) > MAX_REQUEST) return tooLarge();
  const text = await request.text().catch(() => "");
  if (text.length > MAX_REQUEST) return tooLarge();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {}

  const input = readReview(json);
  if (typeof input === "string") return privateReply({ error: input }, 400);
  if (!(await allowOrderGuess(input.orderNumber))) return tooMany();

  const { productSlug, orderNumber, phone, rating, title, body } = input;
  try {
    const order = await db.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        status: true,
        paymentStatus: true,
        shippingPhone: true,
        guestPhone: true,
        items: { select: { productId: true, product: { select: { slug: true } } } },
      },
    });
    const item = order?.items.find(({ product }) => product.slug === productSlug);
    if (
      !order ||
      !item ||
      !phoneMatches(phone, order) ||
      order.paymentStatus !== "COMPLETED" ||
      order.status === "CANCELLED" ||
      order.status === "REFUNDED"
    ) {
      return privateReply({ error: NO_ORDER }, 404);
    }

    await db.review.create({
      data: {
        id: reviewId(order.id, item.productId),
        productId: item.productId,
        rating,
        title,
        body,
        isVerified: true,
        isFeatured: false,
      },
      select: { id: true },
    });
    return privateReply({ saved: true }, 201);
  } catch (error) {
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    if (code === "P2002") return privateReply({ error: "You have already reviewed this apple for this order." }, 409);
    // Only the kind of error: a database message can repeat the order number and what was written.
    console.error("[REVIEW_ERROR]", name, code);
    return privateReply({ error: "Could not send your review. Please try again." }, 500);
  }
}

export const SHOWN_REVIEWS = 20;

const newestFirst: Prisma.ReviewOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];

/** Approved reviews only, without ids or anything about the order or buyer. */
export async function loadProductReviews(db: Pick<PrismaClient, "review">, productId: string) {
  const where = { productId, isFeatured: true };
  const [summary, reviews] = await Promise.all([
    db.review.aggregate({ where, _avg: { rating: true }, _count: true }),
    db.review.findMany({
      where,
      orderBy: newestFirst,
      take: SHOWN_REVIEWS,
      select: { rating: true, title: true, body: true, isVerified: true, createdAt: true },
    }),
  ]);
  return { count: summary._count, average: summary._avg.rating ?? 0, reviews };
}

export function parseReviewSearch(params: URLSearchParams) {
  const show = params.get("show") || null;
  if (show && show !== "on" && show !== "off") throw new SearchError("Unknown filter.");
  return { show, page: parsePage(params) };
}

export async function loadReviewPage(db: Pick<PrismaClient, "review">, { show, page }: ReturnType<typeof parseReviewSearch>) {
  const where: Prisma.ReviewWhereInput = show ? { isFeatured: show === "on" } : {};
  const [total, items] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: newestFirst,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        isVerified: true,
        isFeatured: true,
        createdAt: true,
        product: { select: { name: true, slug: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize: PAGE_SIZE };
}

const notFound = () => new ChangeError("This review no longer exists.", 404);

/** Puts a review on the site or takes it off. Nothing else can be changed. */
export async function changeReview(db: Pick<PrismaClient, "review">, id: string, body: unknown) {
  const { isFeatured } = (body ?? {}) as { isFeatured?: unknown };
  if (typeof isFeatured !== "boolean" || Object.keys(body as object).length !== 1) {
    throw new SearchError("Only whether the review is on the site can be changed.");
  }
  const { count } = await db.review.updateMany({ where: { id }, data: { isFeatured } });
  if (!count) throw notFound();
  return { id, isFeatured };
}

export async function deleteReview(db: Pick<PrismaClient, "review">, id: string) {
  const { count } = await db.review.deleteMany({ where: { id } });
  if (!count) throw notFound();
  return { id };
}
