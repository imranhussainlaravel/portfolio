import { NextRequest, NextResponse } from "next/server";
import { AI_MODEL, isAiConfigured } from "@/lib/chat/ai";
import { isTursoRemote } from "@/lib/chat/db";
import { requireAdmin } from "@/lib/chat/http";
import { conversationCounts, listConversations, unreadCounts, type ConversationFilter } from "@/lib/chat/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILTERS: ConversationFilter[] = ["all", "needs_human", "open", "closed"];

/** GET /api/admin/conversations?filter=&q= — inbox list with counts and system health. */
export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const raw = request.nextUrl.searchParams.get("filter") ?? "all";
  const filter = (FILTERS.includes(raw as ConversationFilter) ? raw : "all") as ConversationFilter;
  const q = request.nextUrl.searchParams.get("q") ?? "";

  const [conversations, counts] = await Promise.all([listConversations(filter, q), conversationCounts()]);
  const unread = await unreadCounts(conversations.map((c) => c.id));

  return NextResponse.json(
    {
      conversations: conversations.map((c) => ({ ...c, unread: unread[c.id] ?? 0 })),
      counts,
      health: {
        ai: isAiConfigured(),
        model: AI_MODEL,
        persistentDb: isTursoRemote || !process.env.VERCEL,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
