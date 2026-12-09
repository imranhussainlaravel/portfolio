import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "./adminAuth";
import { ADMIN_SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./session";

/** Attaches the admin session cookie to a response. */
export function setSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function clientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** We never store raw IPs, only a salted hash for abuse correlation. */
export function hashIp(ip: string): string {
  const salt = process.env.ADMIN_SESSION_SECRET ?? "portfolio";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export function visitorToken(request: NextRequest): string {
  return request.headers.get("x-chat-token")?.trim() ?? "";
}

/** Returns a 401 response when the admin cookie is missing or invalid, else null. */
export async function requireAdmin(request: NextRequest): Promise<NextResponse | null> {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (await verifyAdminSession(token)) return null;
  return jsonError("Unauthorized", 401);
}

/* ---------- Tiny in-memory rate limiter ----------
 * Good enough for a portfolio: one serverless instance handles bursts from a
 * single visitor, and the per-conversation caps below bound the AI spend. */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const nowMs = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < nowMs) {
    buckets.set(key, { count: 1, resetAt: nowMs + windowMs });
    if (buckets.size > 5000) {
      for (const [k, b] of buckets) if (b.resetAt < nowMs) buckets.delete(k);
    }
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

export async function readJson<T>(request: NextRequest): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
