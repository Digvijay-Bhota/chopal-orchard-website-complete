import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { cancelOrder } from "@/lib/orderRefunds";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Cancels a paid order that has not left. No money is moved and no email is sent. */
export function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return adminResponse(request, "Failed to cancel the order.", async () =>
    cancelOrder(prisma, (await params).id, await request.json().catch(() => null))
  );
}
