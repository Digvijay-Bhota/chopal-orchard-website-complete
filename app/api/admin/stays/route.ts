import { NextRequest } from "next/server";
import { loadStayPage, parseStaySearch } from "@/lib/adminRecords";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load stay requests.", async () =>
    loadStayPage(prisma, parseStaySearch(request.nextUrl.searchParams), new Date())
  );
}
