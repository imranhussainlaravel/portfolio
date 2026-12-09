import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { buildKnowledge, whatsappLink } from "./knowledge";
import type { AiResult, ChatMessage, ChatOption, Conversation } from "./types";

/**
 * The AI agent behind the chat widget.
 *
 * One Messages API call per visitor message, with a structured (JSON schema)
 * response so the reply, the quick-reply options and the lead details come
 * back in one validated object. No tools, no agent loop: the "actions" are
 * executed by the widget (open WhatsApp, follow a link) or by the route
 * handler (escalate to Imran), which keeps the model's job small and cheap.
 */

export const AI_MODEL = process.env.CHAT_AI_MODEL?.trim() || "claude-opus-5-5";

/** Hard cap on AI replies per conversation so a runaway visitor cannot run up a bill. */
export const MAX_AI_REPLIES = Number(process.env.CHAT_MAX_AI_REPLIES ?? 40);

export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim());
}

const OptionSchema = z.object({
  label: z.string(),
  kind: z.enum(["say", "whatsapp", "email", "link", "human"]),
  value: z.string(),
});

const ResultSchema = z.object({
  reply: z.string(),
  options: z.array(OptionSchema),
  lead: z.object({
    name: z.string().nullable(),
    email: z.string().nullable(),
    company: z.string().nullable(),
    phone: z.string().nullable(),
    intent: z.enum(["hiring", "project", "question", "other"]),
    score: z.number(),
  }),
  summary: z.string(),
  escalate: z.boolean(),
});

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ maxRetries: 1, timeout: 45_000 });
  return client;
}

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

function toHistory(messages: ChatMessage[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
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

function clampOptions(options: ChatOption[]): ChatOption[] {
  const seen = new Set<string>();
  const out: ChatOption[] = [];
  for (const o of options) {
    const label = o.label.trim().slice(0, 32);
    if (!label || seen.has(label.toLowerCase())) continue;
    if (o.kind === "link" && !o.value.startsWith("/")) continue;
    seen.add(label.toLowerCase());
    out.push({ label, kind: o.kind, value: o.value.trim().slice(0, 500) });
    if (out.length === 4) break;
  }
  return out;
}

export async function generateReply(
  conversation: Conversation,
  messages: ChatMessage[],
): Promise<{ result: AiResult; source: "model" | "fallback"; error?: string }> {
  if (!isAiConfigured()) return { result: fallbackResult("unconfigured"), source: "fallback", error: "ANTHROPIC_API_KEY not set" };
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

  try {
    const response = await getClient().messages.parse({
      model: AI_MODEL,
      // Replies are deliberately short (see system prompt), so a small cap is a hard reason here.
      max_tokens: 1024,
      system: [
        // Stable knowledge first so it is a cacheable prefix...
        { type: "text", text: buildKnowledge(), cache_control: { type: "ephemeral" } },
        // ...and the per-conversation context after the breakpoint.
        { type: "text", text: `## This conversation\n${context}` },
      ],
      messages: history,
      output_config: {
        format: zodOutputFormat(ResultSchema),
        effort: "low",
      },
    });

    if (response.stop_reason === "refusal") {
      return { result: fallbackResult("refusal"), source: "fallback", error: "refusal" };
    }
    const parsed = response.parsed_output;
    if (!parsed) {
      return { result: fallbackResult("error"), source: "fallback", error: `unparsed (${response.stop_reason})` };
    }

    const score = Math.max(0, Math.min(100, Math.round(parsed.lead.score)));
    return {
      source: "model",
      result: {
        reply: parsed.reply.trim(),
        options: clampOptions(parsed.options),
        lead: { ...parsed.lead, score },
        summary: parsed.summary.trim().slice(0, 300),
        escalate: parsed.escalate,
      },
    };
  } catch (error) {
    let reason = "unknown";
    if (error instanceof Anthropic.AuthenticationError) reason = "auth";
    else if (error instanceof Anthropic.RateLimitError) reason = "rate_limit";
    else if (error instanceof Anthropic.APIError) reason = `api_${error.status}`;
    else if (error instanceof Error) reason = error.message;
    console.error("[chat] AI reply failed:", reason);
    return { result: fallbackResult("error"), source: "fallback", error: reason };
  }
}
