import { NextRequest, NextResponse } from "next/server";
import { jsonError, readJson, requireAdmin } from "@/lib/chat/http";
import {
  addMessage,
  deleteConversation,
  getConversation,
  listMessages,
  markSeen,
  updateConversation,
} from "@/lib/chat/repo";
import type { ConversationMode, ConversationStatus } from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/admin/conversations/:id?after= — full thread (marks it as seen). */
export async function GET(request: NextRequest, { params }: Params) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;

  const conversation = await getConversation(id);
  if (!conversation) return jsonError("Not found", 404);

  const after = Number(request.nextUrl.searchParams.get("after") ?? 0);
  const messages = await listMessages(id, Number.isFinite(after) ? after : 0, 500);
  if (messages.length) await markSeen(id);

  return NextResponse.json({ conversation, messages }, { headers: { "Cache-Control": "no-store" } });
}

type Patch = {
  status?: ConversationStatus;
  mode?: ConversationMode;
  needsHuman?: boolean;
  visitorName?: string | null;
  visitorEmail?: string | null;
  visitorCompany?: string | null;
  visitorPhone?: string | null;
};

/** PATCH /api/admin/conversations/:id — take over / hand back / close / reopen / edit lead. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;

  const conversation = await getConversation(id);
  if (!conversation) return jsonError("Not found", 404);

  const body = (await readJson<Patch>(request)) ?? {};
  const patch: Parameters<typeof updateConversation>[1] = {};
  const notes: string[] = [];

  if (body.mode === "ai" || body.mode === "human") {
    if (body.mode !== conversation.mode) {
      patch.mode = body.mode;
      if (body.mode === "human") {
        patch.needsHuman = false;
        notes.push("Imran joined the chat and is replying personally.");
      } else {
        notes.push("Imran has stepped away. The AI assistant is back to help with anything else.");
      }
    }
  }
  if (body.status === "open" || body.status === "closed") {
    if (body.status !== conversation.status) {
      patch.status = body.status;
      if (body.status === "closed") {
        patch.needsHuman = false;
        notes.push("This conversation was closed. You can still reach Imran on WhatsApp or email.");
      }
    }
  }
  if (typeof body.needsHuman === "boolean") patch.needsHuman = body.needsHuman;
  for (const key of ["visitorName", "visitorEmail", "visitorCompany", "visitorPhone"] as const) {
    if (key in body) {
      const v = body[key];
      patch[key] = typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;
    }
  }

  await updateConversation(id, patch);
  const newMessages = [];
  for (const note of notes) newMessages.push(await addMessage(id, "system", note));

  return NextResponse.json({ conversation: await getConversation(id), messages: newMessages });
}

/** DELETE /api/admin/conversations/:id */
export async function DELETE(request: NextRequest, { params }: Params) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;
  await deleteConversation(id);
  return NextResponse.json({ ok: true });
}
