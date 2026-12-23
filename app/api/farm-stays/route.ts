import { after, NextRequest } from "next/server";
import { emailStayRequest } from "@/lib/emailEvents";
import { submitFarmStay } from "@/lib/farmStayRequests";
import { prisma } from "@/lib/prisma";

export function POST(request: NextRequest) {
  return submitFarmStay(prisma, request, new Date(), (id) => after(() => emailStayRequest(prisma, id)));
}
