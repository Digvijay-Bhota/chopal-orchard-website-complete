import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;

    if (token?.role !== "ADMIN") {
      return NextResponse.redirect(
        new URL("/admin/login", req.url)
      );
    }

    return NextResponse.next();
  },
  {
    // The sign-in page itself is skipped, so refusing a non-admin cannot loop.
    pages: { signIn: "/admin/login" },
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  }
);

export const config = {
  // Every admin page, so new ones are protected automatically.
  matcher: ["/admin/:path*"],
};
