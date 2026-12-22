import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { createBatch, loadBatchPage, parseBatchSearch } from "@/lib/batchRecords";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load batches.", async () =>
    loadBatchPage(prisma, parseBatchSearch(request.nextUrl.searchParams))
  );
}

export function POST(request: NextRequest) {
  return adminResponse(request, "Failed to save the batch.", async () =>
    createBatch(prisma, await request.json().catch(() => null))
  );
}
