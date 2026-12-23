import { after, NextRequest } from "next/server";
import { emailVisitRequest } from "@/lib/emailEvents";
import { prisma } from "@/lib/prisma";
import { submitVisit } from "@/lib/visits";

export function POST(request: NextRequest) {
  return submitVisit(prisma, request, new Date(), (id) => after(() => emailVisitRequest(prisma, id)));
}
