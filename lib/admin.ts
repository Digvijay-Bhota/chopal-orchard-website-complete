import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

/** Returns an error response unless the request comes from a signed-in ADMIN. */
export async function requireAdmin(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (token.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  return null;
}
