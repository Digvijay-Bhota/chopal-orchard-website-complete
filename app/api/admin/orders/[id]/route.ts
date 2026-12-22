import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** What the packing slip needs: no prices, notes or payment ids. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authError = await requireAdmin(request);
    if (authError) return authError;

    const order = await prisma.order.findUnique({
      where: { id: (await params).id },
      select: {
        orderNumber: true,
        createdAt: true,
        status: true,
        paymentStatus: true,
        refundRequired: true,
        shippingName: true,
        shippingAddress: true,
        shippingCity: true,
        shippingState: true,
        shippingPincode: true,
        shippingPhone: true,
        items: {
          select: { id: true, batchCode: true, quantityKg: true, product: { select: { name: true } } },
        },
      },
    });
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

    return NextResponse.json(order, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[ADMIN_ORDER_FETCH_ERROR]", error);
    return NextResponse.json({ error: "Failed to load the order" }, { status: 500 });
  }
}
