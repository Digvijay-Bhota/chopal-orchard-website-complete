import { prisma } from "@/lib/prisma";
import { trackOrder } from "@/lib/track";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return trackOrder(prisma, request);
}
