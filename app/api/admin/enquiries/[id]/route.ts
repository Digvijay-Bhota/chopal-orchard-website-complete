import { NextRequest } from "next/server";
import { changeEnquiryStatus } from "@/lib/adminRecords";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Changes the status only: no email and no payment change. */
export function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return adminResponse(request, "Failed to update the enquiry.", async () =>
    changeEnquiryStatus(prisma, (await params).id, await request.json().catch(() => null))
  );
}
