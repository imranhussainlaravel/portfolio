"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  HiOutlineChatBubbleLeftRight,
  HiOutlineEnvelope,
  HiOutlinePaperAirplane,
  HiOutlineXMark,
} from "react-icons/hi2";
import styles from "./ChatWidget.module.scss";

const OPEN_EVENT = "portfolio:open-chat";
const TEASER_KEY = "chat-teaser-seen";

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

type Message = { from: "me" | "them"; text: string };

const quickReplies = [
  "I have a project for you",
  "We're hiring, are you available?",
  "I need help with Laravel / Stripe",
];

/**
 * Floating chat. Messages are sent through WhatsApp (opened in a new tab with
 * the text pre-filled), with email as a fallback, so no third-party chat script
 * is loaded on the site.
 */
export const ChatWidget = ({ name, avatar, email, whatsappLink }: ChatWidgetProps) => {
  const firstName = name.split(" ")[0];
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const greeted = useRef(false);

  const greet = useCallback(() => {
    if (greeted.current) return;
    greeted.current = true;
    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      setMessages([
        { from: "them", text: `Hi there 👋 I'm ${firstName}.` },
        {
          from: "them",
          text: "Tell me about your project or role, and I'll reply on WhatsApp, usually within a few hours.",
        },
      ]);
    }, 900);
  }, [firstName]);

  const openPanel = useCallback(
    (prefill?: string) => {
      setOpen(true);
      setTeaser(false);
      if (prefill) setDraft(prefill);
      greet();
    },
    [greet],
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

  // Keep the newest message in view.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  const send = (text: string) => {
    const message = text.trim();
    if (!message) return;
    setMessages((m) => [...m, { from: "me", text: message }]);
    setDraft("");
    window.open(`${whatsappLink}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      setMessages((m) => [
        ...m,
        {
          from: "them",
          text: "Thanks! WhatsApp should have opened with your message, so just hit send there. Prefer email? Use the link below.",
        },
      ]);
    }, 700);
  };

  const mailto = `mailto:${email}?subject=${encodeURIComponent("Hello from your portfolio")}&body=${encodeURIComponent(draft)}`;

  return (
    <div className={styles.root}>
      {open && (
        <div
          className={styles.panel}
          role="dialog"
          aria-modal="false"
          aria-labelledby="chat-title"
        >
          <div className={styles.panelHeader}>
            <div className={styles.avatarWrap}>
              {/* Plain img on purpose: tiny, already optimised, and avoids next/image config here. */}
              <img src={avatar} alt="" className={styles.avatar} width={40} height={40} />
              <span className={styles.onlineDot} aria-hidden="true" />
            </div>
            <div className={styles.headerText}>
              <span id="chat-title" className={styles.name}>
                Chat with {firstName}
              </span>
              <span className={styles.status}>Usually replies within a few hours</span>
            </div>
            <button type="button" className={styles.close} onClick={closePanel} aria-label="Close chat">
              <HiOutlineXMark />
            </button>
          </div>

          <div ref={bodyRef} className={styles.body} aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.from === "me" ? styles.bubbleMe : styles.bubbleThem}>
                {m.text}
              </div>
            ))}
            {typing && (
              <div className={styles.typing} aria-label={`${firstName} is typing`}>
                <span />
                <span />
                <span />
              </div>
            )}
            {!typing && messages.length > 0 && messages.length <= 2 && (
              <div className={styles.quickReplies}>
                {quickReplies.map((q) => (
                  <button key={q} type="button" className={styles.chip} onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            className={styles.composer}
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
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
              placeholder="Type your message…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            <button type="submit" className={styles.send} aria-label="Send on WhatsApp" disabled={!draft.trim()}>
              <HiOutlinePaperAirplane />
            </button>
          </form>
          <a className={styles.emailLink} href={mailto}>
            <HiOutlineEnvelope aria-hidden="true" /> Prefer email? {email}
          </a>
        </div>
      )}

      {teaser && !open && (
        <button type="button" className={styles.teaser} onClick={() => openPanel()}>
          👋 Have a project in mind? Let's talk.
        </button>
      )}

      <button
        ref={launcherRef}
        type="button"
        className={styles.launcher}
        aria-label={open ? "Close chat" : `Chat with ${firstName}`}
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
