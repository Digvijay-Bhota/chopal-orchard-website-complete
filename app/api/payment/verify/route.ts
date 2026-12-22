import { NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import { prisma } from "@/lib/prisma";
import { finalizePaidOrder } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";

// Prevents Next.js from evaluating this route statically
// during `next build`.
export const dynamic = "force-dynamic";

// ==================================================
// HELPERS
// ==================================================

function isValidRazorpayId(
  value: unknown
) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 100
  );
}

// ==================================================
// POST — Verify Razorpay payment
// ==================================================

export async function POST(
  req: Request
) {
  try {
    // --------------------------------------------------
    // 1. Validate Razorpay configuration
    // --------------------------------------------------

    const razorpayKeyId =
      process.env.RAZORPAY_KEY_ID;

    const razorpaySecret =
      process.env.RAZORPAY_KEY_SECRET;

    if (
      !razorpayKeyId ||
      !razorpaySecret
    ) {
      console.error(
        "[VERIFY_CONFIG_ERROR] Razorpay credentials are missing"
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment verification is not configured",
        },
        { status: 500 }
      );
    }

    // --------------------------------------------------
    // 2. Create Razorpay client at request time
    //
    // IMPORTANT:
    // Do NOT create the Razorpay client at module level.
    //
    // Netlify/Next.js can evaluate this route during
    // `next build`, before runtime environment variables
    // are available to the module.
    // --------------------------------------------------

    const razorpay =
      new Razorpay({
        key_id:
          razorpayKeyId,

        key_secret:
          razorpaySecret,
      });

    // --------------------------------------------------
    // 3. Read request body
    // --------------------------------------------------

    let body: unknown;

    try {
      body =
        await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid request body",
        },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid request body",
        },
        { status: 400 }
      );
    }

    const data =
      body as Record<
        string,
        unknown
      >;

    const razorpayOrderId =
      data.razorpay_order_id;

    const razorpayPaymentId =
      data.razorpay_payment_id;

    const razorpaySignature =
      data.razorpay_signature;

    // --------------------------------------------------
    // 4. Validate Razorpay fields
    // --------------------------------------------------

    if (
      !isValidRazorpayId(
        razorpayOrderId
      ) ||
      !isValidRazorpayId(
        razorpayPaymentId
      ) ||
      !isValidRazorpayId(
        razorpaySignature
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Missing or invalid payment verification fields",
        },
        { status: 400 }
      );
    }

    const browserOrderId =
      String(
        razorpayOrderId
      ).trim();

    const paymentId =
      String(
        razorpayPaymentId
      ).trim();

    const receivedSignature =
      String(
        razorpaySignature
      ).trim();

    // --------------------------------------------------
    // 5. Find our database order
    //
    // We use the Razorpay Order ID only to locate
    // the order that our server previously created.
    // --------------------------------------------------

    const order =
      await prisma.order.findFirst({
        where: {
          razorpayOrderId:
            browserOrderId,
        },

        include: {
          items: true,
        },
      });

    if (!order) {
      console.error(
        "[VERIFY_ORDER_NOT_FOUND]",
        browserOrderId
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment order not found",
        },
        { status: 404 }
      );
    }

    // --------------------------------------------------
    // 6. Verify the SERVER-STORED Razorpay Order ID
    // --------------------------------------------------

    const serverOrderId =
      order.razorpayOrderId;

    if (!serverOrderId) {
      console.error(
        "[VERIFY_ORDER_ID_MISSING]",
        order.id
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment order configuration is invalid",
        },
        { status: 500 }
      );
    }

    if (
      serverOrderId !==
      browserOrderId
    ) {
      console.error(
        "[VERIFY_ORDER_ID_MISMATCH]",
        {
          orderId:
            order.id,

          serverOrderId,

          browserOrderId,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment order mismatch",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 7. Verify Razorpay signature
    // --------------------------------------------------

    const signatureBody =
      `${serverOrderId}|${paymentId}`;

    const expectedSignature =
      crypto
        .createHmac(
          "sha256",
          razorpaySecret
        )
        .update(signatureBody)
        .digest("hex");

    // --------------------------------------------------
    // Timing-safe comparison
    // --------------------------------------------------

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
          receivedSignature,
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
        "[VERIFY_ERROR] Invalid Razorpay signature"
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid payment signature",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 8. Fetch payment directly from Razorpay
    //
    // Signature proves authenticity of the callback.
    //
    // The API fetch verifies the actual payment status,
    // amount, currency, and order association.
    // --------------------------------------------------

    const razorpayPayment =
      await razorpay.payments.fetch(
        paymentId
      );

    // --------------------------------------------------
    // 9. Verify payment belongs to this Razorpay order
    // --------------------------------------------------

    if (
      razorpayPayment.order_id !==
      serverOrderId
    ) {
      console.error(
        "[VERIFY_PAYMENT_ORDER_MISMATCH]",
        {
          paymentId,

          expectedOrderId:
            serverOrderId,

          actualOrderId:
            razorpayPayment.order_id,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment does not belong to this order",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 10. Verify payment amount
    // --------------------------------------------------

    const expectedAmount =
      Math.round(
        Number(order.total) * 100
      );

    const actualAmount =
      Number(
        razorpayPayment.amount
      );

    if (
      !Number.isSafeInteger(
        expectedAmount
      ) ||
      actualAmount !==
        expectedAmount
    ) {
      console.error(
        "[VERIFY_AMOUNT_MISMATCH]",
        {
          orderId:
            order.id,

          expectedAmount,

          actualAmount,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment amount does not match the order",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 11. Verify currency
    // --------------------------------------------------

    if (
      razorpayPayment.currency !==
      order.currency
    ) {
      console.error(
        "[VERIFY_CURRENCY_MISMATCH]",
        {
          orderId:
            order.id,

          expectedCurrency:
            order.currency,

          actualCurrency:
            razorpayPayment.currency,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment currency does not match the order",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 12. Payment must be captured
    //
    // Do not fulfil an order merely because the payment
    // was authorised.
    // --------------------------------------------------

    // Authorized but not captured yet: the webhook will finish it. Do not tell
    // the customer it failed, or they may pay twice.
    if (razorpayPayment.status === "authorized") {
      return NextResponse.json(
        { success: false, pending: true, orderId: order.id },
        { status: 202 }
      );
    }

    if (
      razorpayPayment.status !==
      "captured"
    ) {
      console.warn(
        "[VERIFY_PAYMENT_NOT_CAPTURED]",
        {
          orderId:
            order.id,

          paymentId,

          status:
            razorpayPayment.status,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Payment has not been captured yet",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 13. Prevent the same payment from being attached
    // to another database order
    // --------------------------------------------------

    const existingPayment =
      await prisma.order.findFirst({
        where: {
          razorpayPaymentId:
            paymentId,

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
        "[VERIFY_PAYMENT_REUSED]",
        {
          paymentId,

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
          success: false,
          error:
            "This payment has already been used for another order",
        },
        { status: 409 }
      );
    }

    // --------------------------------------------------
    // 14. Process payment atomically
    // --------------------------------------------------

    const result = await finalizePaidOrder(prisma, order.id, serverOrderId, paymentId);

    if (result.outcome === "duplicate_payment") {
      return NextResponse.json(
        {
          success: false,
          error: `Order ${result.order.orderNumber} was already paid. This second payment is marked for a refund.`,
        },
        { status: 409 }
      );
    }

    if (result.outcome === "refund_required") {
      console.error("[PAID_NEEDS_REFUND]", { orderNumber: result.order.orderNumber, paymentId });
      return NextResponse.json(
        {
          success: false,
          error: `Your payment was received but we could not fulfil order ${result.order.orderNumber}. It is marked for a refund; please keep this order number.`,
        },
        { status: 409 }
      );
    }

    if (
      result.outcome === "paid"
    ) {
      const completedOrder =
        result.order;

      if (
        completedOrder.guestEmail
      ) {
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
      } else {
        console.warn(
          `[EMAIL_WARN] No customer email for order ${completedOrder.orderNumber}`
        );
      }
    }

    // --------------------------------------------------
    // 16. Success response
    // --------------------------------------------------

    return NextResponse.json({
      success: true,

      alreadyProcessed:
        result.outcome === "already_paid",

      message:
        result.outcome === "already_paid"
          ? "Payment was already verified"
          : "Payment verified successfully",

      orderId:
        result.order.id,

      orderNumber:
        result.order.orderNumber,

      razorpayOrderId:
        serverOrderId,

      razorpayPaymentId:
        paymentId,
    });
  } catch (error) {
    console.error(
      "[VERIFY_ERROR]",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "We could not verify your payment. If money was debited, please contact us with your order number.",
      },
      { status: 500 }
    );
  }
}
