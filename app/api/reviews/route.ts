import { prisma } from "@/lib/prisma";
import { submitReview } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return submitReview(prisma, request);
}
