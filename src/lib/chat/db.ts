import { createClient, type Client, type InArgs } from "@libsql/client";
import fs from "fs";
import path from "path";

/**
 * Chat storage on libSQL.
 *
 *  - Production: Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN). Vercel's
 *    filesystem is read-only and ephemeral, so a hosted database is required
 *    for conversations to survive between requests and deploys.
 *  - Local dev: a SQLite file under ./data (git-ignored).
 *  - Vercel without Turso configured: falls back to /tmp so the widget still
 *    works for a demo, with a loud warning. History will not persist.
 */

const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim();

export const isTursoRemote = Boolean(tursoUrl && tursoAuthToken);

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;
let warnedEphemeral = false;

function getClient(): Client {
  if (clientInstance) return clientInstance;

  if (isTursoRemote) {
    clientInstance = createClient({ url: tursoUrl!, authToken: tursoAuthToken! });
    return clientInstance;
  }

  let dataDir: string;
  if (process.env.VERCEL) {
    dataDir = "/tmp/portfolio-chat";
    if (!warnedEphemeral) {
      warnedEphemeral = true;
      console.warn(
        "[chat] TURSO_DATABASE_URL / TURSO_AUTH_TOKEN are not set. Using an ephemeral /tmp database: conversations will be lost between deploys and cold starts.",
      );
    }
  } else {
    dataDir = path.join(process.cwd(), "data");
  }
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  clientInstance = createClient({ url: `file:${path.join(dataDir, "chat.db")}` });
  return clientInstance;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    visitor_token TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    mode TEXT NOT NULL DEFAULT 'ai' CHECK (mode IN ('ai', 'human')),
    needs_human INTEGER NOT NULL DEFAULT 0,
    visitor_name TEXT,
    visitor_email TEXT,
    visitor_company TEXT,
    visitor_phone TEXT,
    intent TEXT,
    summary TEXT,
    lead_score INTEGER NOT NULL DEFAULT 0,
    page_url TEXT,
    referrer TEXT,
    user_agent TEXT,
    ip_hash TEXT,
    country TEXT,
    message_count INTEGER NOT NULL DEFAULT 0,
    ai_replies INTEGER NOT NULL DEFAULT 0,
    last_message_at TEXT NOT NULL,
    last_message_preview TEXT,
    last_sender TEXT,
    admin_last_seen_id INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_last_message ON conversations (last_message_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('visitor', 'ai', 'admin', 'system')),
    text TEXT NOT NULL,
    options_json TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, id)`,
  // Small key/value store for admin state, e.g. the admin password hash.
  `CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

/** Ensures the schema exists (one batched round trip on cold start). */
export async function db(): Promise<Client> {
  const client = getClient();
  if (!initPromise) {
    initPromise = client
      .batch(SCHEMA, "write")
      .then(() => undefined)
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  await initPromise;
  return client;
}

export async function queryAll<T = Record<string, unknown>>(sql: string, args: InArgs = []): Promise<T[]> {
  const client = await db();
  const res = await client.execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function queryOne<T = Record<string, unknown>>(sql: string, args: InArgs = []): Promise<T | null> {
  const rows = await queryAll<T>(sql, args);
  return rows[0] ?? null;
}

export async function run(sql: string, args: InArgs = []): Promise<{ rowsAffected: number; lastInsertRowid?: bigint }> {
  const client = await db();
  const res = await client.execute({ sql, args });
  return { rowsAffected: res.rowsAffected, lastInsertRowid: res.lastInsertRowid };
}
