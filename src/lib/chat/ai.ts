import { z } from "zod";
import { buildKnowledge, whatsappLink } from "./knowledge";
import type { AiResult, ChatMessage, ChatOption, Conversation } from "./types";

/**
 * The AI agent behind the chat widget, running on Groq's free tier through
 * its OpenAI-compatible chat completions endpoint (plain fetch, no SDK).
 *
 * One call per visitor message, in JSON mode, so the reply, the quick-reply
 * options and the lead details come back in one object that we validate
 * ourselves. No tools, no agent loop: the "actions" are executed by the widget
 * (open WhatsApp, follow a link) or by the route handler (escalate to Imran),
 * which keeps the model's job small and cheap.
 */

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Groq retires models over time (llama-3.3-70b-versatile is gone); check
// https://console.groq.com/docs/models if replies fall back with api_404.
export const AI_MODEL = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";

/** Hard cap on AI replies per conversation so a runaway visitor cannot burn the quota. */
export const MAX_AI_REPLIES = Number(process.env.CHAT_MAX_AI_REPLIES ?? 40);

export function isAiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

const KINDS = ["say", "whatsapp", "email", "link", "human"] as const;

// Llama in JSON mode follows the shape well but not perfectly, so every field
// has a safe default rather than failing the whole reply over one bad value.
const OptionSchema = z.object({
  label: z.string(),
  kind: z.enum(KINDS).catch("say"),
  value: z.string().catch(""),
});

const LeadSchema = z.object({
  name: z.string().nullable().catch(null),
  email: z.string().nullable().catch(null),
  company: z.string().nullable().catch(null),
  phone: z.string().nullable().catch(null),
  intent: z.enum(["hiring", "project", "question", "other"]).catch("other"),
  score: z.coerce.number().catch(0),
});

const ResultSchema = z.object({
  reply: z.string().min(1),
  options: z.array(z.unknown()).catch([]),
  lead: LeadSchema.catch({ name: null, email: null, company: null, phone: null, intent: "other", score: 0 }),
  summary: z.string().catch(""),
  escalate: z.boolean().catch(false),
});

/** The first thing a visitor sees. Static: no model call for a widget that is merely opened. */
export function greeting(): { text: string; options: ChatOption[] } {
  return {
    text: "Hi 👋 I'm Imran's AI assistant. Ask me about his Laravel and SaaS work, his availability, or tell me about your project and I'll make sure the details reach him.",
    options: [
      { label: "I have a project in mind", kind: "say", value: "I have a project in mind and want to see if Imran is a fit." },
      { label: "Is he open to roles?", kind: "say", value: "Is Imran available for a remote full-time role?" },
      { label: "Show me his best work", kind: "say", value: "Show me Imran's best work." },
      { label: "Chat on WhatsApp", kind: "whatsapp", value: "Hi Imran, I found your portfolio and would like to talk." },
    ],
  };
}

/** Used when the model is unavailable (no key, outage, cap reached) so the visitor is never left hanging. */
export function fallbackResult(reason: "unconfigured" | "error" | "cap" | "refusal"): AiResult {
  const text =
    reason === "cap"
      ? "We've covered a lot here. The quickest next step is to continue with Imran directly on WhatsApp or email, and I've flagged this chat for him."
      : reason === "unconfigured"
        ? "Thanks for your message! I've passed it to Imran. He usually replies within a few hours, or you can reach him right now on WhatsApp."
        : "I couldn't process that one just now, but your message is saved and Imran has been notified. Want to continue on WhatsApp in the meantime?";
  return {
    reply: text,
    options: [
      { label: "Continue on WhatsApp", kind: "whatsapp", value: "Hi Imran, I was chatting on your portfolio and would like to continue here." },
      { label: "Email Imran", kind: "email", value: "Enquiry from your portfolio" },
    ],
    lead: { name: null, email: null, company: null, phone: null, intent: "other", score: 0 },
    summary: "",
    escalate: true,
  };
}

type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

function toHistory(messages: ChatMessage[]): ChatTurn[] {
  const out: ChatTurn[] = [];
  for (const m of messages.slice(-30)) {
    if (m.sender === "system") continue;
    const role: "user" | "assistant" = m.sender === "visitor" ? "user" : "assistant";
    // The conversation must start with a user turn: drop the static greeting.
    if (!out.length && role === "assistant") continue;
    const text = m.sender === "admin" ? `[Imran, replying personally] ${m.text}` : m.text;
    out.push({ role, content: text });
  }
  return out;
}

function clampOptions(raw: unknown[]): ChatOption[] {
  const seen = new Set<string>();
  const out: ChatOption[] = [];
  for (const item of raw) {
    const parsed = OptionSchema.safeParse(item);
    if (!parsed.success) continue;
    const o = parsed.data;
    const label = o.label.trim().slice(0, 32);
    if (!label || seen.has(label.toLowerCase())) continue;
    if (o.kind === "link" && !o.value.startsWith("/")) continue;
    seen.add(label.toLowerCase());
    out.push({ label, kind: o.kind, value: o.value.trim().slice(0, 500) });
    if (out.length === 4) break;
  }
  return out;
}

/** Pull the JSON object out of the model text, tolerating code fences or stray prose. */
function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("no JSON object in reply");
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

class GroqError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function callGroq(messages: ChatTurn[], signal: AbortSignal): Promise<{ content: string; finish: string }> {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY!.trim()}`,
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages,
      temperature: 0.4,
      // Replies are deliberately short (see system prompt), so a small cap is a hard reason here.
      max_tokens: 1024,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      detail = body.error?.message ?? "";
    } catch {
      /* body was not JSON */
    }
    throw new GroqError(response.status, detail || response.statusText);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  };
  const choice = data.choices?.[0];
  return { content: choice?.message?.content ?? "", finish: choice?.finish_reason ?? "unknown" };
}

export async function generateReply(
  conversation: Conversation,
  messages: ChatMessage[],
): Promise<{ result: AiResult; source: "model" | "fallback"; error?: string }> {
  if (!isAiConfigured()) return { result: fallbackResult("unconfigured"), source: "fallback", error: "GROQ_API_KEY not set" };
  if (conversation.aiReplies >= MAX_AI_REPLIES) return { result: fallbackResult("cap"), source: "fallback" };

  const history = toHistory(messages);
  if (!history.length || history[history.length - 1].role !== "user") {
    return { result: fallbackResult("error"), source: "fallback", error: "no visitor turn" };
  }

  const context = [
    conversation.pageUrl ? `Visitor is on page: ${conversation.pageUrl}` : null,
    conversation.visitorName ? `Known name: ${conversation.visitorName}` : null,
    conversation.visitorEmail ? `Known email: ${conversation.visitorEmail}` : null,
    conversation.visitorCompany ? `Known company: ${conversation.visitorCompany}` : null,
    conversation.summary ? `Previous summary: ${conversation.summary}` : null,
    `WhatsApp link to offer: ${whatsappLink()}`,
  ]
    .filter(Boolean)
    .join("\n");

  const turns: ChatTurn[] = [
    { role: "system", content: `${buildKnowledge()}\n\n## This conversation\n${context}` },
    ...history,
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    let answer: { content: string; finish: string };
    try {
      answer = await callGroq(turns, controller.signal);
    } catch (error) {
      // One retry for transient server-side failures; everything else surfaces.
      if (error instanceof GroqError && error.status >= 500) answer = await callGroq(turns, controller.signal);
      else throw error;
    }

    if (!answer.content) {
      return { result: fallbackResult("error"), source: "fallback", error: `empty (${answer.finish})` };
    }
    const parsed = ResultSchema.safeParse(extractJson(answer.content));
    if (!parsed.success) {
      return { result: fallbackResult("error"), source: "fallback", error: `unparsed (${answer.finish})` };
    }

    const { data } = parsed;
    const score = Math.max(0, Math.min(100, Math.round(data.lead.score)));
    return {
      source: "model",
      result: {
        reply: data.reply.trim(),
        options: clampOptions(data.options),
        lead: { ...data.lead, score },
        summary: data.summary.trim().slice(0, 300),
        escalate: data.escalate,
      },
    };
  } catch (error) {
    let reason = "unknown";
    if (error instanceof GroqError) {
      reason = error.status === 401 ? "auth" : error.status === 429 ? "rate_limit" : `api_${error.status}: ${error.message}`;
    } else if (error instanceof Error) {
      reason = error.name === "AbortError" ? "timeout" : error.message;
    }
    console.error("[chat] AI reply failed:", reason);
    return { result: fallbackResult("error"), source: "fallback", error: reason };
  } finally {
    clearTimeout(timer);
  }
}
