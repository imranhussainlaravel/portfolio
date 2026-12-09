import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, rateLimit, visitorToken } from "@/lib/chat/http";
import { addMessage, getConversationForVisitor, updateConversation } from "@/lib/chat/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/chat/:id/handoff — visitor asks for Imran to join (the "human" option). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!rateLimit(`handoff:${clientIp(request)}`, 5, 60_000)) return jsonError("Too many requests", 429);

  const conversation = await getConversationForVisitor(id, visitorToken(request));
  if (!conversation) return jsonError("Conversation not found", 404);

  const messages = [];
  if (!conversation.needsHuman) {
    await updateConversation(conversation.id, { needsHuman: true });
    messages.push(
      await addMessage(
        conversation.id,
        "system",
        "Imran has been notified. He'll join here or reply on WhatsApp/email as soon as he's free. Feel free to leave more details in the meantime.",
      ),
    );
  }

  return NextResponse.json({
    conversation: { id: conversation.id, status: conversation.status, mode: conversation.mode, needsHuman: true },
    messages,
  });
}
