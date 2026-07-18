import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionToken } from "@/lib/auth";

export const runtime = "nodejs";

// POST /api/login — exchange the shared password for a session cookie.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const expected = process.env.APP_PASSWORD;

  if (!expected) {
    // No password configured — nothing to log into.
    return NextResponse.json({ ok: true });
  }
  if (typeof body.password !== "string" || body.password !== expected) {
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await sessionToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
