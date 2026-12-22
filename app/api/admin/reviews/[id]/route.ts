import { NextRequest } from "next/server";
import { adminResponse } from "@/lib/adminRoute";
import { prisma } from "@/lib/prisma";
import { changeReview, deleteReview } from "@/lib/reviews";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export function PATCH(request: NextRequest, { params }: Context) {
  return adminResponse(request, "Failed to update the review.", async () =>
    changeReview(prisma, (await params).id, await request.json().catch(() => null))
  );
}

export function DELETE(request: NextRequest, { params }: Context) {
  return adminResponse(request, "Failed to delete the review.", async () => deleteReview(prisma, (await params).id));
}
