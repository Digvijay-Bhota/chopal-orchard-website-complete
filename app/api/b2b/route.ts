import { after, NextRequest } from "next/server";
import { emailEnquiry } from "@/lib/emailEvents";
import { prisma } from "@/lib/prisma";
import { submitEnquiry } from "@/lib/wholesale";

export function POST(request: NextRequest) {
  return submitEnquiry(prisma, request, (id) => after(() => emailEnquiry(prisma, id)));
}
