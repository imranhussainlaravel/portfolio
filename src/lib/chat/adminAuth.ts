import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { queryAll, run } from "./db";
import { getAdminPassword, safeEqual, verifySessionToken } from "./session";

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number, options: { N: number }) => Promise<Buffer>;

/**
 * Admin password, stored in the database so it can be changed from the panel.
 *
 * Order of precedence when checking a login:
 *   1. ADMIN_PASSWORD_RESET=true  → the Vercel ADMIN_PASSWORD is accepted and the
 *      stored password is wiped (forgot-password recovery; remove the flag after).
 *   2. A password saved from the panel (admin_settings.password_hash).
 *   3. Otherwise the ADMIN_PASSWORD env var, used for the very first login.
 *
 * Changing the password records the time; sessions issued before it are
 * rejected, so every other device is signed out.
 */

export type PasswordSource = "db" | "env" | "none";

const KEY_HASH = "password_hash";
const KEY_CHANGED = "password_changed_at";
const SCRYPT_N = 16384;
const KEY_LEN = 64;

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LEN, { N: SCRYPT_N });
  return `scrypt$${SCRYPT_N}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

async function verifyHash(password: string, stored: string): Promise<boolean> {
  const [algo, nStr, saltStr, hashStr] = stored.split("$");
  if (algo !== "scrypt" || !saltStr || !hashStr) return false;
  const expected = Buffer.from(hashStr, "base64url");
  const actual = await scrypt(password, Buffer.from(saltStr, "base64url"), expected.length, { N: Number(nStr) || SCRYPT_N });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readStored(): Promise<{ hash: string; changedAt: number } | null> {
  const rows = await queryAll<{ key: string; value: string }>(`SELECT key, value FROM admin_settings WHERE key IN (?, ?)`, [
    KEY_HASH,
    KEY_CHANGED,
  ]);
  const hash = rows.find((r) => r.key === KEY_HASH)?.value;
  if (!hash) return null;
  const changedAt = Number(rows.find((r) => r.key === KEY_CHANGED)?.value ?? 0);
  return { hash, changedAt: Number.isFinite(changedAt) ? changedAt : 0 };
}

function resetRequested(): boolean {
  const v = process.env.ADMIN_PASSWORD_RESET?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/** Which password a login is currently checked against. */
export async function passwordSource(): Promise<PasswordSource> {
  if (!resetRequested() && (await readStored())) return "db";
  return getAdminPassword() ? "env" : "none";
}

/** Verifies a password against the active source. Never throws on a wrong password. */
export async function checkAdminPassword(password: string): Promise<{ ok: boolean; source: PasswordSource }> {
  if (!password) return { ok: false, source: await passwordSource() };

  if (resetRequested()) {
    const envPw = getAdminPassword();
    const ok = Boolean(envPw && (await safeEqual(password, envPw)));
    if (ok) {
      // Recovery login: drop the stored password so the panel can set a fresh one.
      await run(`DELETE FROM admin_settings WHERE key IN (?, ?)`, [KEY_HASH, KEY_CHANGED]);
    }
    return { ok, source: "env" };
  }

  const stored = await readStored();
  if (stored) return { ok: await verifyHash(password, stored.hash), source: "db" };

  const envPw = getAdminPassword();
  if (!envPw) return { ok: false, source: "none" };
  return { ok: await safeEqual(password, envPw), source: "env" };
}

/** Saves a new password and returns the change timestamp (ms). */
export async function setAdminPassword(password: string): Promise<number> {
  const changedAt = Date.now();
  const now = new Date(changedAt).toISOString();
  const hash = await hashPassword(password);
  await run(
    `INSERT INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [KEY_HASH, hash, now],
  );
  await run(
    `INSERT INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [KEY_CHANGED, String(changedAt), now],
  );
  return changedAt;
}

/** Signature + expiry check, then rejects sessions issued before the last password change. */
export async function verifyAdminSession(token: string | undefined | null): Promise<boolean> {
  const issuedAt = await verifySessionToken(token);
  if (issuedAt === null) return false;
  try {
    const stored = await readStored();
    if (stored && stored.changedAt > issuedAt) return false;
    return true;
  } catch (error) {
    // Database down: do not lock the admin out of a panel that cannot load anyway.
    console.error("[admin] session check could not read the database:", error instanceof Error ? error.message : error);
    return true;
  }
}
