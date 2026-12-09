/**
 * Signed admin session tokens (HMAC-SHA256 via Web Crypto), so they work in
 * Node route handlers and server components alike.
 *
 * Token format: `<expiresAtMs>.<issuedAtMs>.<nonce>.<signature>`. The signature
 * covers everything before it, so a token cannot be forged or extended without
 * ADMIN_SESSION_SECRET. issuedAt lets a password change invalidate older
 * sessions (see adminAuth.ts).
 */

export const ADMIN_SESSION_COOKIE = "portfolio_admin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

const DEV_ONLY_SECRET = "dev-only-insecure-secret-change-me-please-0123456789";

function getSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  // Never fall back to a known secret in production: fail closed.
  if (process.env.NODE_ENV === "production") return null;
  return DEV_ONLY_SECRET;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function getKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

/** Creates a new signed token. Throws if no secret is configured in production. */
export async function createSessionToken(): Promise<string> {
  const secret = getSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not set (min 32 characters). Admin login is disabled until it is configured.");
  }
  const issuedAt = Date.now();
  const expiresAt = issuedAt + SESSION_MAX_AGE_SECONDS * 1000;
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const payload = `${expiresAt}.${issuedAt}.${nonce}`;
  const sig = await crypto.subtle.sign("HMAC", await getKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(sig)}`;
}

/**
 * Returns the token's issue time (ms) for an unexpired token signed with the
 * current secret, else null. Prefer verifyAdminSession() from adminAuth.ts,
 * which also honours password changes.
 */
export async function verifySessionToken(token: string | undefined | null): Promise<number | null> {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [expiresAtStr, issuedAtStr, nonce, sigStr] = parts;

  const expiresAt = Number(expiresAtStr);
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(expiresAt) || !Number.isFinite(issuedAt) || expiresAt < Date.now()) return null;

  const sig = fromBase64Url(sigStr);
  if (!sig) return null;

  const valid = await crypto.subtle.verify("HMAC", await getKey(secret), sig, encoder.encode(`${expiresAtStr}.${issuedAtStr}.${nonce}`));
  return valid ? issuedAt : null;
}

/** Constant-time string comparison for the admin password check. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const key = await crypto.subtle.importKey("raw", encoder.encode("portfolio-admin-compare"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const [ha, hb] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b)),
  ]);
  const ua = new Uint8Array(ha);
  const ub = new Uint8Array(hb);
  let diff = ua.length ^ ub.length;
  for (let i = 0; i < ua.length; i++) diff |= ua[i] ^ ub[i];
  return diff === 0;
}

export function getAdminPassword(): string | null {
  const pw = process.env.ADMIN_PASSWORD?.trim() || process.env.PAGE_ACCESS_PASSWORD?.trim();
  return pw && pw.length > 0 ? pw : null;
}
