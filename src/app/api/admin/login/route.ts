import { NextRequest, NextResponse } from "next/server";
import { checkAdminPassword } from "@/lib/chat/adminAuth";
import { clientIp, jsonError, rateLimit, readJson, setSessionCookie } from "@/lib/chat/http";
import { createSessionToken } from "@/lib/chat/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/login — password check (database first, env var for first login), sets the signed session cookie. */
export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  if (!rateLimit(`admin-login:${ip}`, 8, 10 * 60_000)) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson<{ password?: string }>(request);
  const password = typeof body?.password === "string" ? body.password : "";

  let check: Awaited<ReturnType<typeof checkAdminPassword>>;
  try {
    check = await checkAdminPassword(password);
  } catch (error) {
    console.error("[admin] password check failed:", error instanceof Error ? error.message : error);
    return jsonError("Login is temporarily unavailable (database error).", 503);
  }

  if (check.source === "none") {
    console.error("[admin] No admin password: set ADMIN_PASSWORD for the first login");
    return jsonError("Admin login is not configured on this deployment.", 500);
  }
  if (!check.ok) return jsonError("Incorrect password", 401);

  try {
    const token = await createSessionToken();
    return setSessionCookie(NextResponse.json({ ok: true, source: check.source }), token);
  } catch (error) {
    console.error("[admin] login failed:", error instanceof Error ? error.message : error);
    return jsonError("Admin login is not configured (ADMIN_SESSION_SECRET missing).", 500);
  }
}
