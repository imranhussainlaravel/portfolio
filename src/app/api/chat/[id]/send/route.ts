import { NextRequest, NextResponse } from "next/server";
import { generateReply } from "@/lib/chat/ai";
import { clientIp, jsonError, rateLimit, readJson, visitorToken } from "@/lib/chat/http";
import { addMessage, getConversationForVisitor, listMessages, updateConversation } from "@/lib/chat/repo";
import type { ChatMessage } from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { message?: string };

/**
 * POST /api/chat/:id/send — visitor sends a message.
 * Stores it, and unless Imran has taken over, asks the AI for a reply and
 * returns every new message (AI reply, system notes) in one response.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ip = clientIp(request);
  if (!rateLimit(`send:${ip}`, 20, 60_000)) return jsonError("You're sending messages too quickly. Give it a moment.", 429);

  const conversation = await getConversationForVisitor(id, visitorToken(request));
  if (!conversation) return jsonError("Conversation not found", 404);
  if (conversation.status === "closed") return jsonError("This conversation is closed", 410);

  const body = await readJson<Body>(request);
  const text = typeof body?.message === "string" ? body.message.trim() : "";
  if (!text) return jsonError("Message is required", 400);
  if (text.length > 1500) return jsonError("Message is too long (max 1500 characters)", 400);

  const newMessages: ChatMessage[] = [];
  newMessages.push(await addMessage(conversation.id, "visitor", text));

  let mode = conversation.mode;
  let needsHuman = conversation.needsHuman;

  if (conversation.mode === "ai") {
    const history = await listMessages(conversation.id, 0, 60);
    const { result, source } = await generateReply(conversation, history);

    newMessages.push(await addMessage(conversation.id, "ai", result.reply, result.options));

    const patch: Parameters<typeof updateConversation>[1] = {};
    if (source === "model") {
      if (result.lead.name && !conversation.visitorName) patch.visitorName = result.lead.name.slice(0, 120);
      if (result.lead.email && !conversation.visitorEmail) patch.visitorEmail = result.lead.email.slice(0, 200);
      if (result.lead.company && !conversation.visitorCompany) patch.visitorCompany = result.lead.company.slice(0, 160);
      if (result.lead.phone && !conversation.visitorPhone) patch.visitorPhone = result.lead.phone.slice(0, 60);
      if (result.lead.intent) patch.intent = result.lead.intent;
      if (result.summary) patch.summary = result.summary;
      if (result.lead.score > conversation.leadScore) patch.leadScore = result.lead.score;
    }
    if (result.escalate && !conversation.needsHuman) {
      patch.needsHuman = true;
      needsHuman = true;
      newMessages.push(
        await addMessage(conversation.id, "system", "Imran has been notified and can join this chat. You'll also get a reply by email or WhatsApp if you shared one."),
      );
    }
    if (Object.keys(patch).length) await updateConversation(conversation.id, patch);
  } else {
    mode = "human";
  }

  return NextResponse.json({
    conversation: { id: conversation.id, status: conversation.status, mode, needsHuman },
    messages: newMessages,
  });
}
