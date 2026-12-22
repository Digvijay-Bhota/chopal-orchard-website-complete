import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";
import { loadReviewPage, parseReviewSearch } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load reviews.", async () =>
    loadReviewPage(prisma, parseReviewSearch(request.nextUrl.searchParams))
  );
}
