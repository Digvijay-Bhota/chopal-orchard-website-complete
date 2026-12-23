import { orderDetails } from "@/lib/orderDetails";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return orderDetails(prisma, request, (await params).id);
}
