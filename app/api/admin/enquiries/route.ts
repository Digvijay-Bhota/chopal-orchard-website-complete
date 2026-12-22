import { NextRequest } from "next/server";
import { loadEnquiryPage, parseEnquirySearch } from "@/lib/adminRecords";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load enquiries.", async () =>
    loadEnquiryPage(prisma, parseEnquirySearch(request.nextUrl.searchParams))
  );
}
