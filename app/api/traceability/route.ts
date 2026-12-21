import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Public endpoint: exact batch codes only. Never search customer records here.
const BATCH_CODE = /^[A-Z0-9-]{3,40}$/;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawCode = searchParams.get("batchCode") || searchParams.get("code");
    const code = rawCode?.trim().toUpperCase();

    if (!code) {
      return NextResponse.json({ error: "Batch code is required" }, { status: 400 });
    }

    const batch = BATCH_CODE.test(code)
      ? await prisma.batchTraceability.findUnique({
          where: { batchCode: code },
          include: { product: { select: { name: true, variety: true } } },
        })
      : null;

    if (!batch) {
      return NextResponse.json({ error: "No batch found with that code." }, { status: 404 });
    }

    return NextResponse.json({
      batchCode: batch.batchCode,
      productName: batch.product.name,
      productVariety: batch.product.variety.replace(/_/g, " "),
      harvestDate: batch.harvestDate,
      treeBlock: batch.treeBlock,
      farmerNotes: batch.farmerNotes,
      images: batch.images,
      isVerified: batch.isVerified,
    });
  } catch (error) {
    console.error("Traceability API Error:", error);
    return NextResponse.json({ error: "Could not check that code. Please try again." }, { status: 500 });
  }
}
