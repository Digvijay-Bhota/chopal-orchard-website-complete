import { allowOrderGuess, phoneMatches, privateReply, readOrderNumber, readPhone, tooMany } from "@/lib/orderProof";
import { allow, clientIp } from "@/lib/rateLimit";

/** The part of Prisma this needs, so tests can pass a stand-in. */
export interface TrackDb {
  order: {
    findUnique(args: {
      where: { orderNumber: string };
      select: { status: true; trackingUrl: true; shippingPhone: true; guestPhone: true };
    }): PromiseLike<{
      status: string;
      trackingUrl: string | null;
      shippingPhone: string;
      guestPhone: string | null;
    } | null>;
  };
}

/**
 * Looks up an order by number and phone. Returns only the status and tracking
 * link, and answers the same way for a wrong phone as for a missing order.
 */
export async function trackOrder(db: TrackDb, request: Request) {
  if (!(await allow(`track-ip:${clientIp(request)}`, 10, 15 * 60))) return tooMany();

  const body = await request.json().catch(() => null);
  const orderNumber = readOrderNumber(body?.orderNumber);
  const phone = readPhone(body?.phone);
  if (!orderNumber || !phone) {
    return privateReply({ error: "Enter your order number and the phone number used for the order." }, 400);
  }

  // Also limit per order, so changing address does not allow endless guesses.
  if (!(await allowOrderGuess(orderNumber))) return tooMany();

  try {
    const order = await db.order.findUnique({
      where: { orderNumber },
      select: { status: true, trackingUrl: true, shippingPhone: true, guestPhone: true },
    });
    if (!order || !phoneMatches(phone, order)) {
      return privateReply({ error: "No order matches that order number and phone." }, 404);
    }
    const trackingUrl = order.trackingUrl?.startsWith("https://") ? order.trackingUrl : null;
    return privateReply({ status: order.status, trackingUrl });
  } catch (error) {
    console.error("[TRACK_ERROR]", error);
    return privateReply({ error: "Could not check your order. Please try again." }, 500);
  }
}
