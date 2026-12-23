import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { loadEmailProblems, parseEmailSearch, resendEmail } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return adminResponse(request, "Failed to load emails.", async () =>
    loadEmailProblems(prisma, parseEmailSearch(request.nextUrl.searchParams), new Date())
  );
}

/** Sends one failed email again. */
export function POST(request: NextRequest) {
  return adminResponse(request, "Failed to send the email.", async () =>
    resendEmail(prisma, await request.json().catch(() => null))
  );
}
