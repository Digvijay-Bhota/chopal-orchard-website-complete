import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { prisma } from "@/lib/prisma";
import { HOLD_MINUTES, TX_OPTIONS, heldKg, lockProduct } from "@/lib/orders";
import { allow, clientIp } from "@/lib/rateLimit";
import { seasonState } from "@/lib/season";
import { BOX_SIZES_KG, MAX_BOXES } from "@/lib/boxes";
import { DELIVERY_AREAS, deliveryCharge } from "@/lib/delivery";

// ==================================================
// HELPERS
// ==================================================

function cleanString(
  value: unknown,
  maxLength: number
) {
  if (
    typeof value !== "string"
  ) {
    return null;
  }

  const cleaned =
    value.trim();

  if (!cleaned) {
    return null;
  }

  return cleaned.slice(
    0,
    maxLength
  );
}

// ==================================================
// POST — Create Razorpay payment order
// ==================================================

export async function POST(
  request: NextRequest
) {
  try {
    if (!(await allow(`create-order:${clientIp(request)}`, 10, 15 * 60))) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    // --------------------------------------------------
    // 1. Validate Razorpay configuration
    // --------------------------------------------------

    const razorpayKeyId =
      process.env.RAZORPAY_KEY_ID;

    const razorpayKeySecret =
      process.env.RAZORPAY_KEY_SECRET;

    if (
      !razorpayKeyId ||
      !razorpayKeySecret
    ) {
      console.error(
        "[PAYMENT_CONFIG_ERROR] Razorpay credentials are missing"
      );

      return NextResponse.json(
        {
          error:
            "Payment service is not configured",
        },
        { status: 500 }
      );
    }

    // --------------------------------------------------
    // 2. Create Razorpay client at request time
    //
    // IMPORTANT:
    // Do NOT initialize Razorpay at module/build time.
    //
    // Netlify and Next.js may evaluate API route modules
    // during `next build`. Creating the client here means
    // Razorpay is initialized only when an actual request
    // reaches this route.
    // --------------------------------------------------

    const razorpay =
      new Razorpay({
        key_id:
          razorpayKeyId,

        key_secret:
          razorpayKeySecret,
      });

    // --------------------------------------------------
    // 3. Read request body
    // --------------------------------------------------

    let body: unknown;

    try {
      body =
        await request.json();
    } catch {
      return NextResponse.json(
        {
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

    // --------------------------------------------------
    // 4. Read customer/order fields
    // --------------------------------------------------

    const guestEmail =
      cleanString(
        data.guestEmail,
        254
      );

    const guestPhone =
      cleanString(
        data.guestPhone,
        30
      );

    const guestName =
      cleanString(
        data.guestName,
        100
      );

    const shippingAddress =
      cleanString(
        data.shippingAddress,
        300
      );

    const shippingCity =
      cleanString(
        data.shippingCity,
        100
      );

    const shippingState =
      cleanString(
        data.shippingState,
        100
      );

    const shippingPincode =
      cleanString(
        data.shippingPincode,
        20
      );

    const productSlug =
      cleanString(
        data.productSlug,
        200
      );

    // --------------------------------------------------
    // 5. Validate product
    //
    // IMPORTANT:
    // Product slug is the only client-supplied product
    // identifier we trust.
    //
    // We deliberately do NOT accept productName as a
    // fallback because names are not guaranteed to be
    // unique.
    // --------------------------------------------------

    if (!productSlug) {
      return NextResponse.json(
        {
          error:
            "Product is required",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 6. Validate quantity
    // --------------------------------------------------

    if (
      !guestName ||
      !guestEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) ||
      !guestPhone ||
      !/^\+?[0-9 -]{10,15}$/.test(guestPhone) ||
      !shippingAddress ||
      !shippingCity ||
      !shippingState ||
      !shippingPincode ||
      !/^[0-9]{6}$/.test(shippingPincode)
    ) {
      return NextResponse.json(
        { error: "Please enter your name, email, phone, full address and 6 digit pincode." },
        { status: 400 }
      );
    }

    const rawQuantity =
      data.quantityKg;

    const quantity =
      Number(rawQuantity);

    if (
      rawQuantity === null ||
      rawQuantity === undefined ||
      rawQuantity === "" ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Quantity must be greater than 0",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // Quantity precision
    //
    // Prevent absurd precision such as:
    // 0.123456789123 kg
    //
    // Keep maximum 3 decimal places.
    // --------------------------------------------------

    // Sold in whole 5 kg and 10 kg boxes.
    const maxKg = Number(process.env.MAX_ORDER_KG) || BOX_SIZES_KG[1] * MAX_BOXES;
    if (!Number.isInteger(quantity / BOX_SIZES_KG[0]) || quantity > maxKg) {
      return NextResponse.json(
        { error: `Choose 5 kg or 10 kg boxes, up to ${maxKg} kg per order.` },
        { status: 400 }
      );
    }
    const roundedQuantity = quantity;

    // Worked out here from the pincode. NEVER trust a charge sent by the browser.
    const shippingCost = deliveryCharge(shippingPincode, roundedQuantity);
    if (shippingCost === null) {
      return NextResponse.json(
        { error: `We do not deliver to this pincode yet. We deliver to ${DELIVERY_AREAS}.` },
        { status: 400 }
      );
    }

    const product =
      await prisma.product.findUnique(
        {
          where: {
            slug: productSlug,
          },
        }
      );

    if (!product) {
      return NextResponse.json(
        {
          error:
            "Product not found",
        },
        { status: 404 }
      );
    }

    // --------------------------------------------------
    // 8. Check product availability
    // --------------------------------------------------

    if (!product.isAvailable) {
      return NextResponse.json(
        {
          error:
            "Product is currently unavailable",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 9. Check stock
    // --------------------------------------------------

    if (seasonState(product) === "closed") {
      return NextResponse.json({ error: "The season is closed for this apple." }, { status: 400 });
    }

    const availableStock =
      Number(
        product.stockKg
      );

    if (
      !Number.isFinite(
          availableStock
        ) ||
        availableStock <
          roundedQuantity
    ) {
      return NextResponse.json(
        {
          error:
            `Only ${availableStock} kg is available`,
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 10. Calculate price FROM DATABASE
    //
    // NEVER trust a price sent by the browser.
    // --------------------------------------------------

    const unitPrice =
      Number(
        product.pricePerKg
      );

    if (
      !Number.isFinite(
        unitPrice
      ) ||
      unitPrice <= 0
    ) {
      console.error(
        "[INVALID_PRODUCT_PRICE]",
        {
          productId:
            product.id,

          productSlug:
            product.slug,
        }
      );

      return NextResponse.json(
        {
          error:
            "Product price is invalid",
        },
        { status: 400 }
      );
    }

    const applesInPaise = Math.round(Math.round(unitPrice * 100) * roundedQuantity);
    const amountInPaise = applesInPaise + shippingCost * 100;
    const subtotal = applesInPaise / 100;
    const tax = 0;
    const total = amountInPaise / 100;

    if (
      !Number.isSafeInteger(
        amountInPaise
      ) ||
      amountInPaise < 100
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid payment amount",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 12. Generate internal order number
    // --------------------------------------------------

    const orderNumber =
      `CHP-ORD-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)
        .toUpperCase()}`;

    // --------------------------------------------------
    // 13. Create unique Razorpay receipt
    //
    // Razorpay receipt:
    // - maximum 40 characters
    // - should be unique
    // --------------------------------------------------

    const receipt =
      `chp_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;

    // --------------------------------------------------
    // 14. Create Razorpay order
    // --------------------------------------------------

    const razorpayOrder =
      await razorpay.orders.create(
        {
          amount:
            amountInPaise,

          currency:
            "INR",

          receipt,

          partial_payment:
            false,
        }
      );

    // --------------------------------------------------
    // 15. Create database order
    //
    // IMPORTANT:
    // Payment is still PENDING.
    //
    // We do NOT mark the order as paid here.
    // --------------------------------------------------

    // Check and reserve under a row lock, so two buyers cannot both get the last box.
    const order =
      await prisma.$transaction(async (tx) => {
        await lockProduct(tx, product.id);

        // A buyer retrying releases their own earlier hold. Both ids must match.
        const previousId = cleanString(data.previousDbOrderId, 100);
        const previousRazorpayId = cleanString(data.previousRazorpayOrderId, 100);
        if (previousId && previousRazorpayId) {
          await tx.order.updateMany({
            where: {
              id: previousId,
              razorpayOrderId: previousRazorpayId,
              paymentStatus: "PENDING",
            },
            data: { holdExpiresAt: new Date() },
          });
        }

        const current = await tx.product.findUnique({
          where: { id: product.id },
          select: { stockKg: true },
        });
        const now = new Date();

        const liveHolds = await tx.order.count({
          where: { guestPhone, paymentStatus: "PENDING", holdExpiresAt: { gt: now } },
        });
        if (liveHolds >= 3) return null;

        const free =
          Number(current?.stockKg ?? 0) - (await heldKg(tx, product.id, now));
        if (free < roundedQuantity) return null;

        return tx.order.create({
        data: {
          orderNumber,

          guestEmail,

          guestPhone,

          guestName,

          status:
            "PENDING",

          paymentStatus:
            "PENDING",

          paymentId:
            null,

          razorpayOrderId:
            razorpayOrder.id,

          razorpayPaymentId:
            null,

          holdExpiresAt:
            new Date(now.getTime() + HOLD_MINUTES * 60_000),

          paymentMethod:
            "RAZORPAY",

          subtotal,

          shippingCost,

          tax,

          total,

          currency:
            "INR",

          shippingName: guestName,
          shippingAddress,
          shippingCity,
          shippingState,
          shippingPincode,
          shippingPhone: guestPhone,

          items: {
            create: {
              productId:
                product.id,

              quantityKg:
                roundedQuantity,

              unitPrice,

              totalPrice:
                subtotal,
            },
          },
        },

        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  variety: true,
                },
              },
            },
          },
        },
      });
      }, TX_OPTIONS);

    if (!order) {
      return NextResponse.json(
        { error: "Not enough stock is available right now. Try a smaller quantity or try again later." },
        { status: 409 }
      );
    }

    // --------------------------------------------------
    // 16. Return only what the checkout needs
    // --------------------------------------------------

    return NextResponse.json(
      {
        success: true,

        id:
          razorpayOrder.id,

        orderId:
          razorpayOrder.id,

        razorpayOrderId:
          razorpayOrder.id,

        dbOrderId:
          order.id,

        orderNumber:
          order.orderNumber,

        amount:
          razorpayOrder.amount,

        currency:
          razorpayOrder.currency,

        keyId:
          razorpayKeyId,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[PAYMENT_ORDER_CREATION_ERROR]",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "Failed to create payment order",
      },
      { status: 500 }
    );
  }
}
