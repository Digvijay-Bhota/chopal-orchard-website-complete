import { NextRequest, NextResponse } from "next/server";
import { BATCH_CODE, normalizeBatchCode } from "@/lib/batchInput";
import { varietyName } from "@/lib/enquiry";
import { prisma } from "@/lib/prisma";
import { allow, clientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

// Public endpoint: exact batch codes only. Never search customer records here.

export async function GET(request: NextRequest) {
  if (!(await allow(`trace:${clientIp(request)}`, 30, 10 * 60))) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawCode = searchParams.get("batchCode") || searchParams.get("code");
    const code = rawCode ? normalizeBatchCode(rawCode) : "";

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
      productVariety: varietyName(batch.product.variety),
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
