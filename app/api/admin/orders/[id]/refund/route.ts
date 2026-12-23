import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { recordRefund } from "@/lib/orderRefunds";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Records a refund already made elsewhere. No money is moved. */
export function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return adminResponse(request, "Failed to record the refund.", async () =>
    recordRefund(prisma, (await params).id, await request.json().catch(() => null))
  );
}
