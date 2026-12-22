import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";
import { adjustStock } from "@/lib/productChanges";

export const dynamic = "force-dynamic";

export function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return adminResponse(request, "Failed to change the stock.", async () =>
    adjustStock(prisma, (await params).id, await request.json().catch(() => null))
  );
}
