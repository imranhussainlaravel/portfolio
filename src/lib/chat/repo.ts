import { randomUUID, randomBytes } from "crypto";
import { queryAll, queryOne, run, db } from "./db";
import type {
  ChatMessage,
  ChatOption,
  Conversation,
  ConversationMode,
  ConversationStatus,
  Intent,
  Sender,
} from "./types";

type ConversationRow = {
  id: string;
  visitor_token: string;
  status: ConversationStatus;
  mode: ConversationMode;
  needs_human: number;
  visitor_name: string | null;
  visitor_email: string | null;
  visitor_company: string | null;
  visitor_phone: string | null;
  intent: Intent | null;
  summary: string | null;
  lead_score: number;
  page_url: string | null;
  referrer: string | null;
  user_agent: string | null;
  country: string | null;
  message_count: number;
  ai_replies: number;
  last_message_at: string;
  last_message_preview: string | null;
  last_sender: Sender | null;
  admin_last_seen_id: number;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: number | bigint;
  conversation_id: string;
  sender: Sender;
  text: string;
  options_json: string | null;
  created_at: string;
};

const now = () => new Date().toISOString();

function mapConversation(r: ConversationRow): Conversation {
  return {
    id: r.id,
    status: r.status,
    mode: r.mode,
    needsHuman: Boolean(r.needs_human),
    visitorName: r.visitor_name,
    visitorEmail: r.visitor_email,
    visitorCompany: r.visitor_company,
    visitorPhone: r.visitor_phone,
    intent: r.intent,
    summary: r.summary,
    leadScore: Number(r.lead_score ?? 0),
    pageUrl: r.page_url,
    referrer: r.referrer,
    userAgent: r.user_agent,
    country: r.country,
    messageCount: Number(r.message_count ?? 0),
    aiReplies: Number(r.ai_replies ?? 0),
    lastMessageAt: r.last_message_at,
    lastMessagePreview: r.last_message_preview,
    lastSender: r.last_sender,
    adminLastSeenId: Number(r.admin_last_seen_id ?? 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapMessage(r: MessageRow): ChatMessage {
  let options: ChatOption[] | null = null;
  if (r.options_json) {
    try {
      options = JSON.parse(r.options_json) as ChatOption[];
    } catch {
      options = null;
    }
  }
  return {
    id: Number(r.id),
    conversationId: r.conversation_id,
    sender: r.sender,
    text: r.text,
    options,
    createdAt: r.created_at,
  };
}

export async function createConversation(input: {
  pageUrl?: string | null;
  referrer?: string | null;
  userAgent?: string | null;
  ipHash?: string | null;
  country?: string | null;
}): Promise<{ conversation: Conversation; visitorToken: string }> {
  const id = randomUUID();
  const visitorToken = randomBytes(24).toString("base64url");
  const ts = now();
  await run(
    `INSERT INTO conversations (id, visitor_token, page_url, referrer, user_agent, ip_hash, country, last_message_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      visitorToken,
      input.pageUrl ?? null,
      input.referrer ?? null,
      input.userAgent ?? null,
      input.ipHash ?? null,
      input.country ?? null,
      ts,
      ts,
      ts,
    ],
  );
  const conversation = (await getConversation(id))!;
  return { conversation, visitorToken };
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const row = await queryOne<ConversationRow>(`SELECT * FROM conversations WHERE id = ?`, [id]);
  return row ? mapConversation(row) : null;
}

/** Visitor access: the id alone is not enough, the per-conversation token must match. */
export async function getConversationForVisitor(id: string, token: string): Promise<Conversation | null> {
  if (!token) return null;
  const row = await queryOne<ConversationRow>(`SELECT * FROM conversations WHERE id = ? AND visitor_token = ?`, [
    id,
    token,
  ]);
  return row ? mapConversation(row) : null;
}

export async function addMessage(
  conversationId: string,
  sender: Sender,
  text: string,
  options: ChatOption[] | null = null,
): Promise<ChatMessage> {
  const ts = now();
  const client = await db();
  const res = await client.batch(
    [
      {
        sql: `INSERT INTO messages (conversation_id, sender, text, options_json, created_at) VALUES (?, ?, ?, ?, ?)`,
        args: [conversationId, sender, text, options && options.length ? JSON.stringify(options) : null, ts],
      },
      {
        sql: `UPDATE conversations
              SET message_count = message_count + 1,
                  ai_replies = ai_replies + ?,
                  last_message_at = ?,
                  last_message_preview = ?,
                  last_sender = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [sender === "ai" ? 1 : 0, ts, text.slice(0, 140), sender, ts, conversationId],
      },
    ],
    "write",
  );
  const id = Number(res[0].lastInsertRowid);
  return { id, conversationId, sender, text, options: options && options.length ? options : null, createdAt: ts };
}

export async function listMessages(conversationId: string, afterId = 0, limit = 200): Promise<ChatMessage[]> {
  const rows = await queryAll<MessageRow>(
    `SELECT * FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id ASC LIMIT ?`,
    [conversationId, afterId, limit],
  );
  return rows.map(mapMessage);
}

export async function updateConversation(
  id: string,
  patch: Partial<{
    status: ConversationStatus;
    mode: ConversationMode;
    needsHuman: boolean;
    visitorName: string | null;
    visitorEmail: string | null;
    visitorCompany: string | null;
    visitorPhone: string | null;
    intent: Intent | null;
    summary: string | null;
    leadScore: number;
    adminLastSeenId: number;
  }>,
): Promise<void> {
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  const map: Record<string, string> = {
    status: "status",
    mode: "mode",
    needsHuman: "needs_human",
    visitorName: "visitor_name",
    visitorEmail: "visitor_email",
    visitorCompany: "visitor_company",
    visitorPhone: "visitor_phone",
    intent: "intent",
    summary: "summary",
    leadScore: "lead_score",
    adminLastSeenId: "admin_last_seen_id",
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || !(key in map)) continue;
    sets.push(`${map[key]} = ?`);
    args.push(typeof value === "boolean" ? (value ? 1 : 0) : (value as string | number | null));
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  args.push(now());
  args.push(id);
  await run(`UPDATE conversations SET ${sets.join(", ")} WHERE id = ?`, args);
}

export type ConversationFilter = "all" | "needs_human" | "open" | "closed";

export async function listConversations(filter: ConversationFilter, search = "", limit = 100): Promise<Conversation[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (filter === "needs_human") where.push(`needs_human = 1 AND status = 'open'`);
  if (filter === "open") where.push(`status = 'open'`);
  if (filter === "closed") where.push(`status = 'closed'`);
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push(
      `(visitor_name LIKE ? OR visitor_email LIKE ? OR visitor_company LIKE ? OR summary LIKE ? OR last_message_preview LIKE ?)`,
    );
    args.push(like, like, like, like, like);
  }
  // Conversations with no visitor message yet (widget opened, nothing typed) are noise.
  where.push(`message_count > 0`);
  const rows = await queryAll<ConversationRow>(
    `SELECT * FROM conversations ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY last_message_at DESC LIMIT ?`,
    [...args, limit],
  );
  return rows.map(mapConversation);
}

export async function conversationCounts(): Promise<{ all: number; needsHuman: number; open: number; closed: number; unread: number }> {
  const row = await queryOne<{ all: number; needs_human: number; open: number; closed: number; unread: number }>(
    `SELECT
       COUNT(*) AS all_count,
       SUM(CASE WHEN needs_human = 1 AND status = 'open' THEN 1 ELSE 0 END) AS needs_human,
       SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
       SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed,
       SUM(CASE WHEN last_sender = 'visitor' AND EXISTS (
            SELECT 1 FROM messages m WHERE m.conversation_id = conversations.id AND m.sender = 'visitor' AND m.id > conversations.admin_last_seen_id
          ) THEN 1 ELSE 0 END) AS unread
     FROM conversations WHERE message_count > 0`,
  );
  const r = (row ?? {}) as Record<string, unknown>;
  return {
    all: Number(r.all_count ?? 0),
    needsHuman: Number(r.needs_human ?? 0),
    open: Number(r.open ?? 0),
    closed: Number(r.closed ?? 0),
    unread: Number(r.unread ?? 0),
  };
}

/** Unread visitor messages per conversation (for the inbox badges). */
export async function unreadCounts(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const placeholders = ids.map(() => "?").join(",");
  const rows = await queryAll<{ conversation_id: string; n: number }>(
    `SELECT m.conversation_id, COUNT(*) AS n
     FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE m.sender = 'visitor' AND m.id > c.admin_last_seen_id AND m.conversation_id IN (${placeholders})
     GROUP BY m.conversation_id`,
    ids,
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.conversation_id] = Number(r.n);
  return out;
}

export async function deleteConversation(id: string): Promise<void> {
  const client = await db();
  await client.batch(
    [
      { sql: `DELETE FROM messages WHERE conversation_id = ?`, args: [id] },
      { sql: `DELETE FROM conversations WHERE id = ?`, args: [id] },
    ],
    "write",
  );
}

export async function markSeen(id: string): Promise<void> {
  await run(
    `UPDATE conversations SET admin_last_seen_id = COALESCE((SELECT MAX(m.id) FROM messages m WHERE m.conversation_id = ?), 0) WHERE id = ?`,
    [id, id],
  );
}
