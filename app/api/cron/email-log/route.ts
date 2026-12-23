import { NextRequest, NextResponse } from "next/server";
import { runEmailCleanUp } from "@/lib/emailRetention";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Run daily by Vercel (see vercel.json), which sends CRON_SECRET in the Authorization header. */
export async function GET(request: NextRequest) {
  const { status, body } = await runEmailCleanUp(prisma, {
    authorization: request.headers.get("authorization"),
    secret: process.env.CRON_SECRET,
  });
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
