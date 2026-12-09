import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, rateLimit, readJson } from "@/lib/chat/http";
import {
  ADMIN_SESSION_COOKIE,
  createSessionToken,
  getAdminPassword,
  safeEqual,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/chat/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/login — password check, sets the signed session cookie. */
export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  if (!rateLimit(`admin-login:${ip}`, 8, 10 * 60_000)) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const expected = getAdminPassword();
  if (!expected) {
    console.error("[admin] ADMIN_PASSWORD (or PAGE_ACCESS_PASSWORD) is not set");
    return jsonError("Admin login is not configured on this deployment.", 500);
  }

  const body = await readJson<{ password?: string }>(request);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!(await safeEqual(password, expected))) return jsonError("Incorrect password", 401);

  try {
    const token = await createSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    console.error("[admin] login failed:", error instanceof Error ? error.message : error);
    return jsonError("Admin login is not configured (ADMIN_SESSION_SECRET missing).", 500);
  }
}
