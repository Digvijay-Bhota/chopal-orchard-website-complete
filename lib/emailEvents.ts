/** Which emails go out when something happens. Run these after the response: none of them throws. */

import { OrderStatus, type PrismaClient } from "@prisma/client";
import {
  orderConfirmation,
  orderDelivered,
  orderShipped,
  ownerEnquiry,
  ownerNewOrder,
  ownerRefundNeeded,
  ownerSecondPayment,
  ownerStayRequest,
  ownerVisitRequest,
} from "./email";
import { sendEmail, sendOwnerAlert, type SendOptions } from "./notifications";
import { ADMIN_CANCEL_NOTE, type FinalizeOutcome } from "./orders";

type Db = Pick<PrismaClient, "notificationLog" | "order" | "tourBooking" | "b2BInquiry" | "farmStayRequest">;

const NO_NAME = "Valued Customer";

async function quietly(what: string, work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    // Only the kind of error: a database message can repeat names and addresses.
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    console.error("[EMAIL_PREPARE_FAILED]", what, name, code);
  }
}

async function loadOrder(db: Db, id: string) {
  const order = await db.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      total: true,
      guestName: true,
      guestEmail: true,
      shippingName: true,
      shippingPhone: true,
      shippingAddress: true,
      shippingCity: true,
      shippingState: true,
      shippingPincode: true,
      refundRequired: true,
      refundReason: true,
      items: { select: { quantityKg: true, product: { select: { name: true } } } },
    },
  });
  if (!order) throw new Error("Order not found");
  const alert = {
    orderNumber: order.orderNumber,
    total: Number(order.total),
    name: order.shippingName,
    phone: order.shippingPhone,
    address: `${order.shippingAddress}, ${order.shippingCity}, ${order.shippingState} ${order.shippingPincode}`,
    items: order.items.map((item) => ({ name: item.product.name, kg: Number(item.quantityKg) })),
  };
  return { order, alert };
}

function paidOrder(db: Db, orderId: string, options?: SendOptions) {
  return quietly(`paid order ${orderId}`, async () => {
    const { order, alert } = await loadOrder(db, orderId);
    const confirmation = () =>
      sendEmail(
        db,
        {
          id: `order-confirmation:${order.id}`,
          to: order.guestEmail!,
          ...orderConfirmation({
            customerName: order.guestName || NO_NAME,
            orderNumber: order.orderNumber,
            amountPaid: alert.total,
          }),
        },
        options
      );
    await Promise.all([
      order.guestEmail ? confirmation() : null,
      sendOwnerAlert(db, `owner-order:${order.id}`, ownerNewOrder(alert), options),
    ]);
  });
}

/**
 * Called by both the verify route and the webhook, for every outcome. An already paid order is included
 * in case the first caller stopped before sending; the log sends each email once.
 */
export function emailAfterPayment(
  db: Db,
  { outcome, order: { id } }: { outcome: FinalizeOutcome; order: { id: string } },
  paymentId: string,
  options?: SendOptions
) {
  if (outcome === "paid" || outcome === "already_paid") return paidOrder(db, id, options);
  return quietly(`refund for order ${id}`, async () => {
    const { order, alert } = await loadOrder(db, id);
    // Nothing to chase once the refund is recorded.
    if (order.refundRequired === false) return;
    if (outcome === "refund_required") {
      // A payment reported again after the owner cancelled the order: they know already.
      if (order.refundReason?.includes(ADMIN_CANCEL_NOTE)) return;
      const email = ownerRefundNeeded(alert, paymentId, order.refundReason);
      return sendOwnerAlert(db, `owner-refund:${id}`, email, options);
    }
    const cancelled = order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REFUNDED;
    const email = ownerSecondPayment(alert, paymentId, cancelled);
    return sendOwnerAlert(db, `owner-second-payment:${paymentId}`, email, options);
  });
}

export function emailOrderStatus(
  db: Db,
  order: {
    id: string;
    orderNumber: string;
    guestName: string | null;
    guestEmail: string | null;
    shippingName: string;
    trackingNumber: string | null;
    trackingUrl: string | null;
    deliveryDate: Date | null;
  },
  status: typeof OrderStatus.SHIPPED | typeof OrderStatus.DELIVERED,
  options?: SendOptions
) {
  const { id, guestEmail } = order;
  return quietly(`${status} order ${id}`, async () => {
    if (!guestEmail) return console.warn("[EMAIL_SKIPPED] Order has no customer email:", order.orderNumber);
    const details = { ...order, customerName: order.guestName || order.shippingName || NO_NAME };
    const message =
      status === OrderStatus.SHIPPED
        ? { id: `order-shipped:${id}`, ...orderShipped(details) }
        : { id: `order-delivered:${id}`, ...orderDelivered(details, options?.now?.() ?? new Date()) };
    await sendEmail(db, { ...message, to: guestEmail }, options);
  });
}

export function emailVisitRequest(db: Db, bookingId: string, options?: SendOptions) {
  return quietly(`visit ${bookingId}`, async () => {
    const booking = await db.tourBooking.findUnique({
      where: { id: bookingId },
      select: {
        bookingNumber: true,
        tourDate: true,
        tourSlot: true,
        guestCount: true,
        guestName: true,
        guestPhone: true,
        guestEmail: true,
        amount: true,
        specialRequests: true,
      },
    });
    if (!booking) throw new Error("Booking not found");
    const email = ownerVisitRequest({ ...booking, amount: Number(booking.amount) });
    await sendOwnerAlert(db, `owner-visit:${bookingId}`, email, options);
  });
}

export function emailStayRequest(db: Db, requestId: string, options?: SendOptions) {
  return quietly(`stay request ${requestId}`, async () => {
    const stay = await db.farmStayRequest.findUnique({
      where: { id: requestId },
      select: {
        requestNumber: true,
        stayType: true,
        guestCount: true,
        checkIn: true,
        checkOut: true,
        mealsWanted: true,
        guestName: true,
        guestPhone: true,
        guestEmail: true,
        specialRequests: true,
      },
    });
    if (!stay) throw new Error("Stay request not found");
    await sendOwnerAlert(db, `owner-stay:${requestId}`, ownerStayRequest(stay), options);
  });
}

export function emailEnquiry(db: Db, enquiryId: string, options?: SendOptions) {
  return quietly(`enquiry ${enquiryId}`, async () => {
    const enquiry = await db.b2BInquiry.findUnique({
      where: { id: enquiryId },
      select: {
        inquiryNumber: true,
        companyName: true,
        contactName: true,
        designation: true,
        phone: true,
        email: true,
        businessType: true,
        annualVolumeKg: true,
        targetPrice: true,
        varieties: true,
        deliveryCity: true,
        deliveryState: true,
        deliveryPincode: true,
        packagingType: true,
        deliveryFrequency: true,
        startDate: true,
        contractMonths: true,
        specialRequirements: true,
      },
    });
    if (!enquiry) throw new Error("Enquiry not found");
    const email = ownerEnquiry({
      ...enquiry,
      annualVolumeKg: Number(enquiry.annualVolumeKg),
      targetPrice: enquiry.targetPrice === null ? null : Number(enquiry.targetPrice),
    });
    await sendOwnerAlert(db, `owner-enquiry:${enquiryId}`, email, options);
  });
}
