import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { updateBatch } from "@/lib/batchRecords";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  return adminResponse(request, "Failed to save the batch.", async () =>
    updateBatch(prisma, params.id, await request.json().catch(() => null))
  );
}
