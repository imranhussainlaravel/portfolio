import { NextRequest, NextResponse } from "next/server";
import { jsonError, visitorToken } from "@/lib/chat/http";
import { getConversationForVisitor, listMessages } from "@/lib/chat/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/chat/:id/messages?after=<id> — visitor polls for new messages (Imran's replies, system notes). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const conversation = await getConversationForVisitor(id, visitorToken(request));
  if (!conversation) return jsonError("Conversation not found", 404);

  const after = Number(request.nextUrl.searchParams.get("after") ?? 0);
  const messages = await listMessages(conversation.id, Number.isFinite(after) ? after : 0);

  return NextResponse.json(
    {
      conversation: {
        id: conversation.id,
        status: conversation.status,
        mode: conversation.mode,
        needsHuman: conversation.needsHuman,
      },
      messages,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
