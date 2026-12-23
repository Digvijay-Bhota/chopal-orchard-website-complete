import { allowOrderGuess, phoneMatches, privateReply, readPhone, tooMany } from "@/lib/orderProof";
import { allow, clientIp } from "@/lib/rateLimit";

/** Order ids are short and plain. Anything else is not looked up. */
export const readOrderId = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null;

const SELECT = {
  orderNumber: true,
  shippingPhone: true,
  guestPhone: true,
  guestEmail: true,
  shippingName: true,
  shippingAddress: true,
  shippingCity: true,
  shippingState: true,
  shippingPincode: true,
  trackingNumber: true,
  trackingUrl: true,
} as const;

/** The part of Prisma this needs, so tests can pass a stand-in. */
export interface OrderDetailsDb {
  order: {
    findUnique(args: { where: { id: string }; select: typeof SELECT }): PromiseLike<{
      orderNumber: string;
      shippingPhone: string;
      guestPhone: string | null;
      guestEmail: string | null;
      shippingName: string;
      shippingAddress: string;
      shippingCity: string;
      shippingState: string;
      shippingPincode: string;
      trackingNumber: string | null;
      trackingUrl: string | null;
    } | null>;
  };
}

const noMatch = () => privateReply({ error: "That phone number does not match this order." }, 404);

/**
 * The private part of an order, for someone who has its link and types its phone
 * number. A wrong phone and a missing order get the same answer.
 */
export async function orderDetails(db: OrderDetailsDb, request: Request, id: string) {
  if (!(await allow(`details-ip:${clientIp(request)}`, 10, 15 * 60))) return tooMany();

  const body = await request.json().catch(() => null);
  const phone = readPhone(body?.phone);
  if (!phone) return privateReply({ error: "Enter the phone number used for the order." }, 400);
  const orderId = readOrderId(id);
  if (!orderId) return noMatch();

  try {
    const order = await db.order.findUnique({ where: { id: orderId }, select: SELECT });
    // Counted before the phone is compared. A missing order is counted too, so both behave alike.
    if (!(await allowOrderGuess(order?.orderNumber ?? `id:${orderId}`))) return tooMany();
    if (!order || !phoneMatches(phone, order)) return noMatch();

    return privateReply({
      shippingName: order.shippingName,
      shippingAddress: order.shippingAddress,
      shippingCity: order.shippingCity,
      shippingState: order.shippingState,
      shippingPincode: order.shippingPincode,
      shippingPhone: order.shippingPhone,
      guestEmail: order.guestEmail,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl?.startsWith("https://") ? order.trackingUrl : null,
    });
  } catch (error) {
    // Name and code only: the message could hold order details.
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    console.error("[ORDER_DETAILS_ERROR]", name, code ?? "");
    return privateReply({ error: "Could not show the details. Please try again." }, 500);
  }
}
