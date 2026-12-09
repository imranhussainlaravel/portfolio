import { NextRequest, NextResponse } from "next/server";
import {
  checkAdminPassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordSource,
  setAdminPassword,
} from "@/lib/chat/adminAuth";
import { clientIp, jsonError, rateLimit, readJson, requireAdmin, setSessionCookie } from "@/lib/chat/http";
import { createSessionToken } from "@/lib/chat/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/password — which password is active (db or env). */
export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  return NextResponse.json({ source: await passwordSource() }, { headers: { "Cache-Control": "no-store" } });
}

type Body = { current?: string; next?: string };

/**
 * POST /api/admin/password — change the admin password.
 * Requires the current password again, stores a scrypt hash in the database,
 * signs the caller in with a fresh session and signs out every other device.
 */
export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const ip = clientIp(request);
  if (!rateLimit(`admin-password:${ip}`, 5, 10 * 60_000)) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson<Body>(request);
  const current = typeof body?.current === "string" ? body.current : "";
  const next = typeof body?.next === "string" ? body.next : "";

  if (next.length < MIN_PASSWORD_LENGTH) return jsonError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
  if (next.length > MAX_PASSWORD_LENGTH) return jsonError(`New password must be at most ${MAX_PASSWORD_LENGTH} characters.`, 400);
  if (next === current) return jsonError("New password must be different from the current one.", 400);

  try {
    const check = await checkAdminPassword(current);
    if (!check.ok) return jsonError("Current password is incorrect.", 401);

    await setAdminPassword(next);
    // Re-issue this device's session after the change so it stays signed in.
    const token = await createSessionToken();
    return setSessionCookie(NextResponse.json({ ok: true, source: "db" }), token);
  } catch (error) {
    console.error("[admin] password change failed:", error instanceof Error ? error.message : error);
    return jsonError("Could not save the new password (database error).", 503);
  }
}
