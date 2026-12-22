import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "./admin";
import { ChangeError } from "./adminRecords";
import { SearchError } from "./orderSearch";

/** Checks for an admin first, then answers with what `work` returns. */
export async function adminResponse(request: NextRequest, failure: string, work: () => Promise<unknown>) {
  try {
    const authError = await requireAdmin(request);
    if (authError) return authError;

    return NextResponse.json(await work(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SearchError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof ChangeError) {
      return NextResponse.json({ error: error.message, field: error.field }, { status: error.status });
    }
    console.error("[ADMIN_API_ERROR]", failure, error);
    return NextResponse.json({ error: failure }, { status: 500 });
  }
}
