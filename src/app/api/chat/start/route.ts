import { NextRequest, NextResponse } from "next/server";
import { greeting, isAiConfigured } from "@/lib/chat/ai";
import { clientIp, hashIp, jsonError, rateLimit, readJson } from "@/lib/chat/http";
import { addMessage, createConversation } from "@/lib/chat/repo";
import { run } from "@/lib/chat/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { pageUrl?: string; referrer?: string };

/** POST /api/chat/start — visitor opens the widget; returns the conversation, its token and the greeting. */
export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  if (!rateLimit(`start:${ip}`, 10, 60_000)) return jsonError("Too many requests", 429);

  const body = (await readJson<Body>(request)) ?? {};
  const pageUrl = typeof body.pageUrl === "string" ? body.pageUrl.slice(0, 500) : null;
  const referrer = typeof body.referrer === "string" ? body.referrer.slice(0, 500) : null;

  try {
    const { conversation, visitorToken } = await createConversation({
      pageUrl,
      referrer,
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      ipHash: hashIp(ip),
      country: request.headers.get("x-vercel-ip-country") ?? null,
    });
    const hello = greeting();
    const message = await addMessage(conversation.id, "ai", hello.text, hello.options);
    // The greeting should not count as a "real" message for the inbox.
    await run(`UPDATE conversations SET message_count = 0, last_sender = NULL WHERE id = ?`, [conversation.id]);

    return NextResponse.json(
      {
        conversation: { id: conversation.id, status: conversation.status, mode: conversation.mode, needsHuman: false },
        token: visitorToken,
        messages: [message],
        ai: isAiConfigured(),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[chat] start failed:", error instanceof Error ? error.message : error);
    return jsonError("Chat is temporarily unavailable", 503);
  }
}
