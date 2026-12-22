import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { loadDashboard } from "@/lib/dashboard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const authError = await requireAdmin(request);
    if (authError) return authError;

    return NextResponse.json(await loadDashboard(prisma, new Date()), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[ADMIN_DASHBOARD_ERROR]", error);
    return NextResponse.json({ error: "Failed to load the dashboard" }, { status: 500 });
  }
}
