import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionToken } from "@/lib/auth";

// Gate every page and API route behind the shared password. If APP_PASSWORD is
// unset (local dev), the app is open — production deploys MUST set it.
export async function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const expected = await sessionToken(password);
  if (req.cookies.get(SESSION_COOKIE)?.value === expected) {
    return NextResponse.next();
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("from", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Skip the login flow, Next internals, and PWA assets.
  matcher: [
    "/((?!login|api/login|_next/static|_next/image|favicon.ico|icons|manifest.webmanifest).*)",
  ],
};
