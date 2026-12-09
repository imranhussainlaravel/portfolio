import { NextRequest, NextResponse } from "next/server";
import { jsonError, readJson, requireAdmin } from "@/lib/chat/http";
import { addMessage, getConversation, markSeen, updateConversation } from "@/lib/chat/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/conversations/:id/reply — Imran replies.
 * Replying automatically takes the conversation over from the AI, so the
 * visitor never gets two competing answers.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;

  const conversation = await getConversation(id);
  if (!conversation) return jsonError("Not found", 404);

  const body = await readJson<{ message?: string }>(request);
  const text = typeof body?.message === "string" ? body.message.trim() : "";
  if (!text) return jsonError("Message is required", 400);
  if (text.length > 4000) return jsonError("Message is too long", 400);

  const messages = [];
  if (conversation.mode !== "human") {
    await updateConversation(id, { mode: "human", needsHuman: false, status: "open" });
    messages.push(await addMessage(id, "system", "Imran joined the chat and is replying personally."));
  } else if (conversation.needsHuman || conversation.status === "closed") {
    await updateConversation(id, { needsHuman: false, status: "open" });
  }
  messages.push(await addMessage(id, "admin", text));
  await markSeen(id);

  return NextResponse.json({ conversation: await getConversation(id), messages });
}
