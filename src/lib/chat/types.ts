/**
 * Shared types for the AI live chat (visitor widget, API routes, admin inbox).
 *
 * The API shape mirrors the Nexon live-chat service (start / send / messages
 * polling) so the widget behaves like a classic live chat, with an AI agent
 * answering first and a human able to take over from the admin inbox.
 */

export type Sender = "visitor" | "ai" | "admin" | "system";

/** A quick action the AI attaches to a reply. Rendered as chips in the widget. */
export type ChatOptionKind = "say" | "whatsapp" | "email" | "link" | "human";

export type ChatOption = {
  label: string;
  kind: ChatOptionKind;
  /**
   * say      -> the text sent as the visitor's next message
   * whatsapp -> text pre-filled into the WhatsApp message
   * email    -> subject line for the mailto link
   * link     -> internal path on this site (e.g. /work/trackpilot-ai-remote-work-time-tracking)
   * human    -> ignored; asks Imran to join the conversation
   */
  value: string;
};

export type ChatMessage = {
  id: number;
  conversationId: string;
  sender: Sender;
  text: string;
  options: ChatOption[] | null;
  createdAt: string;
};

export type ConversationStatus = "open" | "closed";
/** ai = assistant replies automatically; human = Imran is handling it, AI paused. */
export type ConversationMode = "ai" | "human";
export type Intent = "hiring" | "project" | "question" | "other";

export type Conversation = {
  id: string;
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
  pageUrl: string | null;
  referrer: string | null;
  userAgent: string | null;
  country: string | null;
  messageCount: number;
  aiReplies: number;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  lastSender: Sender | null;
  adminLastSeenId: number;
  createdAt: string;
  updatedAt: string;
};

/** What the visitor-facing API exposes about a conversation (no admin fields). */
export type PublicConversation = Pick<Conversation, "id" | "status" | "mode" | "needsHuman">;

export type AiResult = {
  reply: string;
  options: ChatOption[];
  lead: {
    name: string | null;
    email: string | null;
    company: string | null;
    phone: string | null;
    intent: Intent;
    score: number;
  };
  summary: string;
  escalate: boolean;
};
