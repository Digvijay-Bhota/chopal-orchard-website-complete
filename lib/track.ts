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

const lastTen = (value: string) => value.replace(/\D/g, "").slice(-10);

function samePhone(entered: string, stored: string | null) {
  return !!stored && lastTen(entered).length === 10 && lastTen(entered) === lastTen(stored);
}

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

const tooMany = () => reply({ error: "Too many attempts. Please wait a while and try again." }, 429);

/**
 * Looks up an order by number and phone. Returns only the status and tracking
 * link, and answers the same way for a wrong phone as for a missing order.
 */
export async function trackOrder(db: TrackDb, request: Request) {
  if (!(await allow(`track-ip:${clientIp(request)}`, 10, 15 * 60))) return tooMany();

  const body = await request.json().catch(() => null);
  const orderNumber = typeof body?.orderNumber === "string" ? body.orderNumber.trim().toUpperCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone : "";
  if (!/^[A-Z0-9-]{5,60}$/.test(orderNumber) || lastTen(phone).length !== 10) {
    return reply({ error: "Enter your order number and the phone number used for the order." }, 400);
  }

  // Also limit per order, so changing address does not allow endless guesses.
  if (!(await allow(`track-order:${orderNumber}`, 10, 60 * 60))) return tooMany();

  try {
    const order = await db.order.findUnique({
      where: { orderNumber },
      select: { status: true, trackingUrl: true, shippingPhone: true, guestPhone: true },
    });
    if (!order || !(samePhone(phone, order.shippingPhone) || samePhone(phone, order.guestPhone))) {
      return reply({ error: "No order matches that order number and phone." }, 404);
    }
    const trackingUrl = order.trackingUrl?.startsWith("https://") ? order.trackingUrl : null;
    return reply({ status: order.status, trackingUrl });
  } catch (error) {
    console.error("[TRACK_ERROR]", error);
    return reply({ error: "Could not check your order. Please try again." }, 500);
  }
}
