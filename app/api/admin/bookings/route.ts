import { NextRequest } from "next/server";
import { loadBookingPage, parseBookingSearch } from "@/lib/adminRecords";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load bookings.", async () =>
    loadBookingPage(prisma, parseBookingSearch(request.nextUrl.searchParams), new Date())
  );
}
