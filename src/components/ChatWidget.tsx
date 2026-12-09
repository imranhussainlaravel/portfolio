"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import {
  HiOutlineArrowPath,
  HiOutlineChatBubbleLeftRight,
  HiOutlineEnvelope,
  HiOutlinePaperAirplane,
  HiOutlineSparkles,
  HiOutlineXMark,
} from "react-icons/hi2";
import type { ChatMessage, ChatOption, PublicConversation } from "@/lib/chat/types";
import styles from "./ChatWidget.module.scss";

const OPEN_EVENT = "portfolio:open-chat";
const TEASER_KEY = "chat-teaser-seen";
const STORAGE_KEY = "portfolio-chat-v1";
const POLL_MS = 3500;

/** Open the chat from anywhere on the page, optionally with a pre-written message. */
export const openChat = (message?: string) => {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { message } }));
};

type ChatWidgetProps = {
  name: string;
  avatar: string;
  email: string;
  /** wa.me link, e.g. https://wa.me/923001234567 */
  whatsappLink: string;
};

type Stored = { id: string; token: string };

type ApiPayload = { conversation: PublicConversation; messages: ChatMessage[]; token?: string; error?: string };

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    return parsed.id && parsed.token ? { id: parsed.id, token: parsed.token } : null;
  } catch {
    return null;
  }
}

function writeStored(value: Stored | null) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

/**
 * Floating AI live chat. Visitors talk to an AI assistant that knows the
 * portfolio; every conversation lands in the admin inbox (/admin) where Imran
 * can take over and reply in person. WhatsApp and email stay one tap away.
 */
export const ChatWidget = ({ name, avatar, email, whatsappLink }: ChatWidgetProps) => {
  const firstName = name.split(" ")[0];
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversation, setConversation] = useState<PublicConversation | null>(null);
  const [typing, setTyping] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storedRef = useRef<Stored | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastIdRef = useRef(0);
  const bootingRef = useRef(false);

  const appendMessages = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const known = new Set(current.map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      if (!fresh.length) return current;
      const next = [...current, ...fresh].sort((a, b) => a.id - b.id);
      lastIdRef.current = next[next.length - 1].id;
      return next;
    });
  }, []);

  const api = useCallback(
    async (path: string, init?: RequestInit): Promise<ApiPayload> => {
      const stored = storedRef.current;
      const res = await fetch(path, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(stored ? { "x-chat-token": stored.token } : {}),
          ...(init?.headers ?? {}),
        },
      });
      const data = (await res.json().catch(() => ({}))) as ApiPayload;
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return data;
    },
    [],
  );

  /** Creates a new conversation (greeting included) and remembers it for this browser. */
  const startFresh = useCallback(async () => {
    const data = await api("/api/chat/start", {
      method: "POST",
      body: JSON.stringify({ pageUrl: window.location.href, referrer: document.referrer || undefined }),
    });
    const stored = { id: data.conversation.id, token: data.token ?? "" };
    storedRef.current = stored;
    writeStored(stored);
    lastIdRef.current = 0;
    setMessages([]);
    setConversation(data.conversation);
    appendMessages(data.messages);
  }, [api, appendMessages]);

  /** Restores a stored conversation, or starts a new one. */
  const boot = useCallback(async () => {
    if (bootingRef.current || storedRef.current) return;
    bootingRef.current = true;
    setConnecting(true);
    setError(null);
    try {
      const stored = readStored();
      if (stored) {
        storedRef.current = stored;
        try {
          const data = await api(`/api/chat/${stored.id}/messages?after=0`);
          setConversation(data.conversation);
          appendMessages(data.messages);
          return;
        } catch (e) {
          const status = (e as { status?: number }).status;
          if (status !== 404) throw e;
          storedRef.current = null;
          writeStored(null);
        }
      }
      await startFresh();
    } catch (e) {
      storedRef.current = null;
      setError(e instanceof Error ? e.message : "Chat is unavailable right now.");
    } finally {
      setConnecting(false);
      bootingRef.current = false;
    }
  }, [api, appendMessages, startFresh]);

  const openPanel = useCallback(
    (prefill?: string) => {
      setOpen(true);
      setTeaser(false);
      if (prefill) setDraft(prefill);
      void boot();
    },
    [boot],
  );

  const closePanel = useCallback(() => {
    setOpen(false);
    launcherRef.current?.focus();
  }, []);

  // Let other components (e.g. the services cards) open the chat.
  useEffect(() => {
    const handler = (e: Event) => openPanel((e as CustomEvent<{ message?: string }>).detail?.message);
    window.addEventListener(OPEN_EVENT, handler);
    return () => window.removeEventListener(OPEN_EVENT, handler);
  }, [openPanel]);

  // One gentle nudge per visit, a few seconds in, then it goes away on its own.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(TEASER_KEY)) return;
    } catch {
      return;
    }
    const show = window.setTimeout(() => {
      setTeaser(true);
      try {
        sessionStorage.setItem(TEASER_KEY, "1");
      } catch {}
    }, 8000);
    const hide = window.setTimeout(() => setTeaser(false), 16000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closePanel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  // Poll for Imran's replies while the panel is open and the tab is visible.
  useEffect(() => {
    if (!open) return;
    let timer: number | undefined;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      const stored = storedRef.current;
      if (stored && document.visibilityState === "visible" && !typing) {
        try {
          const data = await api(`/api/chat/${stored.id}/messages?after=${lastIdRef.current}`);
          if (cancelled) return;
          setConversation(data.conversation);
          appendMessages(data.messages);
        } catch (e) {
          if ((e as { status?: number }).status === 404) {
            storedRef.current = null;
            writeStored(null);
          }
        }
      }
      timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [open, typing, api, appendMessages]);

  // Keep the newest message in view.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || typing) return;
      const stored = storedRef.current;
      if (!stored) {
        await boot();
        if (!storedRef.current) return;
      }
      setDraft("");
      setError(null);
      // Optimistic echo so the message appears instantly.
      const tempId = -Date.now();
      const optimistic: ChatMessage = {
        id: tempId,
        conversationId: storedRef.current!.id,
        sender: "visitor",
        text: message,
        options: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((m) => [...m, optimistic]);
      setTyping(true);
      try {
        const data = await api(`/api/chat/${storedRef.current!.id}/send`, {
          method: "POST",
          body: JSON.stringify({ message }),
        });
        setMessages((m) => m.filter((x) => x.id !== tempId));
        setConversation(data.conversation);
        appendMessages(data.messages);
      } catch (e) {
        setMessages((m) => m.filter((x) => x.id !== tempId));
        setDraft(message);
        const status = (e as { status?: number }).status;
        if (status === 404) {
          storedRef.current = null;
          writeStored(null);
          setError("That conversation expired. Send again to start a new one.");
        } else {
          setError(e instanceof Error ? e.message : "Couldn't send. Please try again.");
        }
      } finally {
        setTyping(false);
      }
    },
    [api, appendMessages, boot, typing],
  );

  const waHref = useCallback(
    (text: string) => (whatsappLink.startsWith("http") ? `${whatsappLink}?text=${encodeURIComponent(text)}` : whatsappLink),
    [whatsappLink],
  );

  const handleOption = useCallback(
    async (option: ChatOption) => {
      switch (option.kind) {
        case "say":
          await send(option.value || option.label);
          return;
        case "whatsapp":
          window.open(waHref(option.value || "Hi Imran, I was chatting on your portfolio."), "_blank", "noopener,noreferrer");
          return;
        case "email":
          window.location.href = `mailto:${email}?subject=${encodeURIComponent(option.value || "Hello from your portfolio")}`;
          return;
        case "link":
          if (option.value.startsWith("/")) {
            closePanel();
            router.push(option.value);
          }
          return;
        case "human": {
          const stored = storedRef.current;
          if (!stored) return;
          try {
            const data = await api(`/api/chat/${stored.id}/handoff`, { method: "POST", body: "{}" });
            setConversation(data.conversation);
            appendMessages(data.messages);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't notify Imran. Try WhatsApp instead.");
          }
        }
      }
    },
    [api, appendMessages, closePanel, email, router, send, waHref],
  );

  const resetConversation = useCallback(async () => {
    storedRef.current = null;
    writeStored(null);
    setConversation(null);
    setMessages([]);
    setError(null);
    setConnecting(true);
    try {
      await startFresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chat is unavailable right now.");
    } finally {
      setConnecting(false);
    }
  }, [startFresh]);

  // Quick-reply chips belong to the most recent AI message, and only while it is still the latest turn.
  const activeOptions = useMemo<ChatOption[]>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.sender === "system") continue;
      return m.sender === "ai" && m.options ? m.options : [];
    }
    return [];
  }, [messages]);

  const closed = conversation?.status === "closed";
  const human = conversation?.mode === "human";
  const statusLine = closed
    ? "Conversation closed"
    : human
      ? `${firstName} is here · replying personally`
      : conversation?.needsHuman
        ? `${firstName} notified · usually replies within hours`
        : "AI assistant · instant replies, 24/7";

  const lastVisitorText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) if (messages[i].sender === "visitor") return messages[i].text;
    return "";
  }, [messages]);
  const waSummary = lastVisitorText
    ? `Hi Imran, I was chatting on your portfolio: "${lastVisitorText.slice(0, 160)}"`
    : "Hi Imran, I found your portfolio and would like to talk.";
  const mailto = `mailto:${email}?subject=${encodeURIComponent("Hello from your portfolio")}&body=${encodeURIComponent(draft || lastVisitorText)}`;

  return (
    <div className={styles.root}>
      {open && (
        <div className={styles.panel} role="dialog" aria-modal="false" aria-labelledby="chat-title">
          <div className={styles.panelHeader} data-mode={human ? "human" : "ai"}>
            <div className={styles.avatarWrap}>
              {/* Plain img on purpose: tiny, already optimised, and avoids next/image config here. */}
              <img src={avatar} alt="" className={styles.avatar} width={40} height={40} />
              <span className={styles.onlineDot} aria-hidden="true" />
            </div>
            <div className={styles.headerText}>
              <span id="chat-title" className={styles.name}>
                {human ? `Chat with ${firstName}` : `${firstName}'s assistant`}
              </span>
              <span className={styles.status}>{statusLine}</span>
            </div>
            <span className={styles.modePill} data-mode={human ? "human" : "ai"}>
              {human ? "● Live" : "✦ AI"}
            </span>
            <button type="button" className={styles.close} onClick={closePanel} aria-label="Close chat">
              <HiOutlineXMark />
            </button>
          </div>

          <div ref={bodyRef} className={styles.body} aria-live="polite">
            {connecting && messages.length === 0 && (
              <div className={styles.typing} aria-label="Connecting">
                <span />
                <span />
                <span />
              </div>
            )}

            {messages.map((m) => {
              if (m.sender === "system") {
                return (
                  <div key={m.id} className={styles.system}>
                    {m.text}
                  </div>
                );
              }
              if (m.sender === "visitor") {
                return (
                  <div key={m.id} className={styles.bubbleMe} data-pending={m.id < 0 || undefined}>
                    {m.text}
                  </div>
                );
              }
              return (
                <div key={m.id} className={styles.themRow}>
                  <span className={styles.themLabel}>
                    {m.sender === "admin" ? (
                      <>
                        <img src={avatar} alt="" className={styles.miniAvatar} width={16} height={16} /> {firstName}
                      </>
                    ) : (
                      <>
                        <HiOutlineSparkles aria-hidden="true" /> Assistant
                      </>
                    )}
                  </span>
                  <div className={m.sender === "admin" ? styles.bubbleAdmin : styles.bubbleThem}>{m.text}</div>
                </div>
              );
            })}

            {typing && (
              <div className={styles.typing} aria-label="Assistant is typing">
                <span />
                <span />
                <span />
              </div>
            )}

            {!typing && !closed && activeOptions.length > 0 && (
              <div className={styles.quickReplies}>
                {activeOptions.map((o) => (
                  <button
                    key={`${o.kind}:${o.label}`}
                    type="button"
                    className={styles.chip}
                    data-kind={o.kind}
                    onClick={() => void handleOption(o)}
                  >
                    {o.kind === "whatsapp" && <FaWhatsapp aria-hidden="true" />}
                    {o.kind === "email" && <HiOutlineEnvelope aria-hidden="true" />}
                    {o.label}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <div className={styles.error} role="alert">
                {error}
              </div>
            )}
          </div>

          {closed ? (
            <div className={styles.closedBar}>
              <span>This chat has ended.</span>
              <button type="button" className={styles.restart} onClick={() => void resetConversation()}>
                <HiOutlineArrowPath aria-hidden="true" /> Start a new chat
              </button>
            </div>
          ) : (
            <form
              className={styles.composer}
              onSubmit={(e) => {
                e.preventDefault();
                void send(draft);
              }}
            >
              <label htmlFor="chat-input" className={styles.srOnly}>
                Your message
              </label>
              <textarea
                id="chat-input"
                ref={inputRef}
                className={styles.input}
                rows={1}
                placeholder={human ? `Message ${firstName}…` : "Ask anything about Imran's work…"}
                value={draft}
                maxLength={1500}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(draft);
                  }
                }}
              />
              <button type="submit" className={styles.send} aria-label="Send message" disabled={!draft.trim() || typing}>
                <HiOutlinePaperAirplane />
              </button>
            </form>
          )}

          <div className={styles.footerBar}>
            <a className={styles.waButton} href={waHref(waSummary)} target="_blank" rel="noopener noreferrer">
              <FaWhatsapp aria-hidden="true" /> Continue on WhatsApp
            </a>
            <a className={styles.emailLink} href={mailto}>
              <HiOutlineEnvelope aria-hidden="true" /> {email}
            </a>
          </div>
        </div>
      )}

      {teaser && !open && (
        <button type="button" className={styles.teaser} onClick={() => openPanel()}>
          👋 Have a project in mind? Ask me anything.
        </button>
      )}

      <button
        ref={launcherRef}
        type="button"
        className={styles.launcher}
        aria-label={open ? "Close chat" : `Chat with ${firstName}'s assistant`}
        aria-expanded={open}
        onClick={() => (open ? closePanel() : openPanel())}
      >
        <span className={styles.launcherIcon} data-open={open}>
          {open ? <HiOutlineXMark /> : <HiOutlineChatBubbleLeftRight />}
        </span>
        {!open && <span className={styles.badgeDot} aria-hidden="true" />}
      </button>
    </div>
  );
};
