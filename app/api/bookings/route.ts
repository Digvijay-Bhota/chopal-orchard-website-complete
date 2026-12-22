import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { submitVisit } from "@/lib/visits";

export function POST(request: NextRequest) {
  return submitVisit(prisma, request);
}
