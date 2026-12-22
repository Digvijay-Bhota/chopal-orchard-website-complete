import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { finalizePaidOrder } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";

// ==================================================
// POST — Razorpay Webhook
// ==================================================

export async function POST(
  req: Request
) {
  try {
    // --------------------------------------------------
    // 1. Read RAW webhook body
    //
    // IMPORTANT:
    // Never use req.json() before signature verification.
    // Razorpay signs the exact raw request body.
    // --------------------------------------------------

    const bodyText =
      await req.text();

    const signature =
      req.headers.get(
        "x-razorpay-signature"
      );

    const eventId =
      req.headers.get(
        "x-razorpay-event-id"
      );

    const webhookSecret =
      process.env
        .RAZORPAY_WEBHOOK_SECRET;

    // --------------------------------------------------
    // 2. Validate webhook configuration
    // --------------------------------------------------

    if (!webhookSecret) {
      console.error(
        "[WEBHOOK_CONFIG_ERROR] RAZORPAY_WEBHOOK_SECRET is not configured"
      );

      return NextResponse.json(
        {
          error:
            "Webhook secret missing",
        },
        { status: 500 }
      );
    }

    if (!signature) {
      return NextResponse.json(
        {
          error:
            "Missing x-razorpay-signature header",
        },
        { status: 400 }
      );
    }

    if (!bodyText) {
      return NextResponse.json(
        {
          error:
            "Empty webhook body",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 3. Verify webhook signature
    // --------------------------------------------------

    const expectedSignature =
      crypto
        .createHmac(
          "sha256",
          webhookSecret
        )
        .update(bodyText)
        .digest("hex");

    let signatureValid =
      false;

    try {
      const expectedBuffer =
        Buffer.from(
          expectedSignature,
          "hex"
        );

      const receivedBuffer =
        Buffer.from(
          signature.trim(),
          "hex"
        );

      if (
        expectedBuffer.length ===
        receivedBuffer.length
      ) {
        signatureValid =
          crypto.timingSafeEqual(
            expectedBuffer,
            receivedBuffer
          );
      }
    } catch {
      signatureValid = false;
    }

    if (!signatureValid) {
      console.error(
        "[WEBHOOK_ERROR] Invalid webhook signature"
      );

      return NextResponse.json(
        {
          error:
            "Invalid signature",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 4. Parse webhook AFTER signature verification
    // --------------------------------------------------

    let eventData: any;

    try {
      eventData =
        JSON.parse(bodyText);
    } catch {
      return NextResponse.json(
        {
          error:
            "Invalid webhook JSON",
        },
        { status: 400 }
      );
    }

    const event =
      eventData?.event;

    // --------------------------------------------------
    // 5. Validate webhook timestamp
    //
    // Razorpay recommends rejecting stale events as a
    // replay-attack guard.
    //
    // created_at is Unix time in seconds.
    // --------------------------------------------------

    console.log(
      "[WEBHOOK_RECEIVED]",
      {
        event,
        eventId,
      }
    );

    // --------------------------------------------------
    // 6. Ignore unrelated events safely
    //
    // We only process successful payment events here.
    // --------------------------------------------------

    if (
      event !==
        "payment.captured" &&
      event !==
        "order.paid"
    ) {
      console.log(
        `[WEBHOOK_IGNORED] Event: ${event}`
      );

      return NextResponse.json({
        success: true,
        message:
          "Event ignored",
      });
    }

    // --------------------------------------------------
    // 7. Read payment entity
    // --------------------------------------------------

    const paymentEntity =
      eventData?.payload
        ?.payment?.entity;

    if (!paymentEntity) {
      console.error(
        "[WEBHOOK_ERROR] Payment entity missing"
      );

      return NextResponse.json(
        {
          error:
            "Payment entity missing from webhook",
        },
        { status: 400 }
      );
    }

    const razorpayOrderId =
      paymentEntity.order_id;

    const razorpayPaymentId =
      paymentEntity.id;

    const paymentStatus =
      paymentEntity.status;

    const paymentAmount =
      Number(
        paymentEntity.amount
      );

    const paymentCurrency =
      paymentEntity.currency;

    // --------------------------------------------------
    // 8. Validate payment fields
    // --------------------------------------------------

    if (
      typeof razorpayOrderId !==
        "string" ||
      !razorpayOrderId
    ) {
      console.error(
        "[WEBHOOK_ERROR] Razorpay Order ID missing"
      );

      return NextResponse.json(
        {
          error:
            "Razorpay Order ID missing",
        },
        { status: 400 }
      );
    }

    if (
      typeof razorpayPaymentId !==
        "string" ||
      !razorpayPaymentId
    ) {
      console.error(
        "[WEBHOOK_ERROR] Razorpay Payment ID missing"
      );

      return NextResponse.json(
        {
          error:
            "Razorpay Payment ID missing",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 9. Payment must be captured
    // --------------------------------------------------

    if (
      paymentStatus !==
      "captured"
    ) {
      console.warn(
        "[WEBHOOK_PAYMENT_NOT_CAPTURED]",
        {
          event,
          razorpayOrderId,
          razorpayPaymentId,
          paymentStatus,
        }
      );

      return NextResponse.json({
        success: true,
        message:
          "Payment is not captured; event ignored",
      });
    }

    // --------------------------------------------------
    // 10. Find our database order
    // --------------------------------------------------

    const order =
      await prisma.order.findFirst({
        where: {
          razorpayOrderId:
            razorpayOrderId,
        },

        include: {
          items: true,
        },
      });

    if (!order) {
      console.error(
        "[WEBHOOK_ORDER_NOT_FOUND]",
        {
          razorpayOrderId,
          razorpayPaymentId,
        }
      );

      // Return 200 so Razorpay doesn't repeatedly retry
      // an event for an order that doesn't exist in our DB.
      return NextResponse.json({
        success: true,
        message:
          "Order not found; event ignored",
      });
    }

    // --------------------------------------------------
    // 11. Verify Razorpay order association
    // --------------------------------------------------

    if (
      order.razorpayOrderId !==
      razorpayOrderId
    ) {
      console.error(
        "[WEBHOOK_ORDER_MISMATCH]",
        {
          databaseOrderId:
            order.id,
          databaseRazorpayOrderId:
            order.razorpayOrderId,
          webhookRazorpayOrderId:
            razorpayOrderId,
        }
      );

      return NextResponse.json(
        {
          error:
            "Payment order mismatch",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 12. Verify amount
    //
    // Database total is stored in INR.
    // Razorpay amount is stored in paise.
    // --------------------------------------------------

    const expectedAmount =
      Math.round(
        Number(order.total) *
          100
      );

    if (
      !Number.isSafeInteger(
        expectedAmount
      ) ||
      !Number.isFinite(
        paymentAmount
      ) ||
      paymentAmount !==
        expectedAmount
    ) {
      console.error(
        "[WEBHOOK_AMOUNT_MISMATCH]",
        {
          orderId:
            order.id,
          orderNumber:
            order.orderNumber,
          expectedAmount,
          paymentAmount,
        }
      );

      return NextResponse.json(
        {
          error:
            "Payment amount does not match the order",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 13. Verify currency
    // --------------------------------------------------

    if (
      paymentCurrency !==
      order.currency
    ) {
      console.error(
        "[WEBHOOK_CURRENCY_MISMATCH]",
        {
          orderId:
            order.id,
          expectedCurrency:
            order.currency,
          paymentCurrency,
        }
      );

      return NextResponse.json(
        {
          error:
            "Payment currency does not match the order",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 14. Prevent payment reuse
    //
    // The same Razorpay payment must never be attached
    // to another database order.
    // --------------------------------------------------

    const existingPayment =
      await prisma.order.findFirst({
        where: {
          razorpayPaymentId:
            razorpayPaymentId,

          NOT: {
            id: order.id,
          },
        },

        select: {
          id: true,
          orderNumber: true,
        },
      });

    if (existingPayment) {
      console.error(
        "[WEBHOOK_PAYMENT_REUSED]",
        {
          razorpayPaymentId,
          existingOrderId:
            existingPayment.id,
          existingOrderNumber:
            existingPayment.orderNumber,
          attemptedOrderId:
            order.id,
        }
      );

      return NextResponse.json(
        {
          error:
            "Payment has already been used for another order",
        },
        { status: 409 }
      );
    }

    // --------------------------------------------------
    // 15. Atomically process payment
    // --------------------------------------------------

    const result = await finalizePaidOrder(prisma, order.id, razorpayOrderId, razorpayPaymentId);

    if (result.outcome === "duplicate_payment") {
      console.error("[DUPLICATE_PAYMENT_NEEDS_REFUND]", {
        orderNumber: result.order.orderNumber,
        razorpayPaymentId,
      });
      return NextResponse.json({ success: true, message: "Recorded for refund" });
    }

    if (result.outcome === "refund_required") {
      // Recorded on the order. Answer 200 so Razorpay stops retrying.
      console.error("[PAID_NEEDS_REFUND]", {
        orderNumber: result.order.orderNumber,
        razorpayPaymentId,
      });
      return NextResponse.json({ success: true, message: "Recorded for refund" });
    }

    if (
      result.outcome === "paid"
    ) {
      const completedOrder =
        result.order;

      if (
        completedOrder.guestEmail
      ) {
        try {
          await sendOrderConfirmationEmail(
            {
              toEmail:
                completedOrder.guestEmail,

              customerName:
                completedOrder.guestName ||
                "Valued Customer",

              orderNumber:
                completedOrder.orderNumber,

              amountPaid:
                Number(
                  completedOrder.total
                ),
            }
          );
        } catch (emailError) {
          // Payment is already successfully processed.
          // Do not make Razorpay retry the webhook merely
          // because email delivery failed.
          console.error(
            "[WEBHOOK_CONFIRMATION_EMAIL_FAILED]",
            emailError
          );
        }
      } else {
        console.warn(
          `[WEBHOOK_EMAIL_SKIPPED] No customer email for order ${completedOrder.orderNumber}`
        );
      }
    }

    // --------------------------------------------------
    // 17. Successful webhook response
    // --------------------------------------------------

    if (
      result.outcome === "already_paid"
    ) {
      console.log(
        `[WEBHOOK_SUCCESS] Already processed: ${result.order.orderNumber}`,
        {
          event,
          eventId,
          razorpayPaymentId,
        }
      );
    } else {
      console.log(
        `[WEBHOOK_SUCCESS] Payment completed: ${result.order.orderNumber}`,
        {
          event,
          eventId,
          razorpayPaymentId,
        }
      );
    }

    return NextResponse.json({
      success: true,

      alreadyProcessed:
        result.outcome === "already_paid",

      message:
        result.outcome === "already_paid"
          ? "Payment was already processed"
          : "Webhook processed successfully",
    });
  } catch (error) {
    console.error(
      "[WEBHOOK_CRASH]",
      error
    );

    return NextResponse.json(
      {
        error: "Webhook handler failed",
      },
      { status: 500 }
    );
  }
}