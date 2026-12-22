import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { loadOrderPage, parseOrderSearch, SearchError } from "@/lib/orderSearch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** One page of orders for the admin, with search and filters. */
export async function GET(request: NextRequest) {
  try {
    const authError = await requireAdmin(request);
    if (authError) return authError;

    const search = parseOrderSearch(request.nextUrl.searchParams);
    return NextResponse.json(await loadOrderPage(prisma, search), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof SearchError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[ADMIN_ORDERS_FETCH_ERROR]", error);
    return NextResponse.json({ error: "Failed to load orders." }, { status: 500 });
  }
}
