import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { ordersCsv } from "@/lib/csv";
import { indiaDate } from "@/lib/dashboard";
import { loadOrderExport, readOrderSearch, SearchError } from "@/lib/orderSearch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** The filtered orders as a CSV download. A POST, so the search text stays out of the URL. */
export async function POST(request: NextRequest) {
  try {
    const authError = await requireAdmin(request);
    if (authError) return authError;

    const search = await readOrderSearch(request);
    const csv = ordersCsv(await loadOrderExport(prisma, search));
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="orders-${indiaDate(new Date())}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof SearchError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[ADMIN_ORDERS_EXPORT_ERROR]", error);
    return NextResponse.json({ error: "Failed to export orders." }, { status: 500 });
  }
}
