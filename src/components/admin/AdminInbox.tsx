"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import {
  HiOutlineArrowLeft,
  HiOutlineArrowRightOnRectangle,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineCheckCircle,
  HiOutlineCpuChip,
  HiOutlineEnvelope,
  HiOutlineHandRaised,
  HiOutlineInboxStack,
  HiOutlineKey,
  HiOutlineMagnifyingGlass,
  HiOutlinePaperAirplane,
  HiOutlineSparkles,
  HiOutlineTrash,
  HiOutlineUserCircle,
} from "react-icons/hi2";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { ChatMessage, Conversation } from "@/lib/chat/types";
import { AdminPasswordDialog } from "./AdminPasswordDialog";
import styles from "./AdminInbox.module.scss";

type Props = { name: string; avatar: string; whatsappLink: string };

type Filter = "all" | "needs_human" | "open" | "closed";
type ListItem = Conversation & { unread: number };
type Counts = { all: number; needsHuman: number; open: number; closed: number; unread: number };
type Health = { ai: boolean; model: string; persistentDb: boolean; passwordSource?: "db" | "env" | "none" };

const LIST_POLL_MS = 6000;
const THREAD_POLL_MS = 3000;

const QUICK_REPLIES = [
  "Hi, Imran here 👋 Thanks for reaching out. How can I help?",
  "Could you share a bit more about the project, timeline and budget range?",
  "Happy to continue on WhatsApp if that's easier for you.",
  "Thanks! I'll review this and get back to you within a few hours.",
];

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "needs_human", label: "Needs you" },
  { key: "open", label: "Open" },
  { key: "closed", label: "Closed" },
];

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function displayName(c: Conversation): string {
  return c.visitorName || c.visitorEmail || c.visitorCompany || "Visitor";
}

function initials(c: Conversation): string {
  const n = displayName(c);
  if (n === "Visitor") return "V";
  return n
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (res.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("Session expired");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const AdminInbox = ({ name, avatar, whatsappLink }: Props) => {
  const router = useRouter();
  const firstName = name.split(" ")[0];

  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ListItem[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const closePassword = useCallback(() => setPasswordOpen(false), []);

  const lastIdRef = useRef(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  /* ---------- list ---------- */

  const loadList = useCallback(async () => {
    try {
      const params = new URLSearchParams({ filter });
      if (query.trim()) params.set("q", query.trim());
      const data = await call<{ conversations: ListItem[]; counts: Counts; health: Health }>(
        `/api/admin/conversations?${params.toString()}`,
      );
      setItems(data.conversations);
      setCounts(data.counts);
      setHealth(data.health);
      setListError(null);
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Couldn't load conversations");
    } finally {
      setLoadingList(false);
    }
  }, [filter, query]);

  useEffect(() => {
    setLoadingList(true);
    const debounce = window.setTimeout(() => void loadList(), query ? 250 : 0);
    return () => window.clearTimeout(debounce);
  }, [loadList, query]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadList();
    }, LIST_POLL_MS);
    return () => window.clearInterval(id);
  }, [loadList]);

  /* ---------- thread ---------- */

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

  const openThread = useCallback(
    async (id: string) => {
      setActiveId(id);
      setActive(null);
      setMessages([]);
      setThreadError(null);
      lastIdRef.current = 0;
      try {
        const data = await call<{ conversation: Conversation; messages: ChatMessage[] }>(`/api/admin/conversations/${id}`);
        setActive(data.conversation);
        appendMessages(data.messages);
        setItems((list) => list.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
      } catch (e) {
        setThreadError(e instanceof Error ? e.message : "Couldn't load this conversation");
      }
    },
    [appendMessages],
  );

  useEffect(() => {
    if (!activeId) return;
    const id = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const data = await call<{ conversation: Conversation; messages: ChatMessage[] }>(
          `/api/admin/conversations/${activeId}?after=${lastIdRef.current}`,
        );
        setActive(data.conversation);
        appendMessages(data.messages);
      } catch {
        /* transient: the next tick retries */
      }
    }, THREAD_POLL_MS);
    return () => window.clearInterval(id);
  }, [activeId, appendMessages]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const patch = useCallback(
    async (body: Record<string, unknown>) => {
      if (!activeId || busyAction) return;
      setBusyAction(true);
      try {
        const data = await call<{ conversation: Conversation; messages: ChatMessage[] }>(
          `/api/admin/conversations/${activeId}`,
          { method: "PATCH", body: JSON.stringify(body) },
        );
        setActive(data.conversation);
        appendMessages(data.messages);
        void loadList();
      } catch (e) {
        setThreadError(e instanceof Error ? e.message : "Action failed");
      } finally {
        setBusyAction(false);
      }
    },
    [activeId, appendMessages, busyAction, loadList],
  );

  const reply = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!activeId || !message || sending) return;
      setSending(true);
      setThreadError(null);
      try {
        const data = await call<{ conversation: Conversation; messages: ChatMessage[] }>(
          `/api/admin/conversations/${activeId}/reply`,
          { method: "POST", body: JSON.stringify({ message }) },
        );
        setDraft("");
        setActive(data.conversation);
        appendMessages(data.messages);
        void loadList();
      } catch (e) {
        setThreadError(e instanceof Error ? e.message : "Couldn't send");
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    },
    [activeId, appendMessages, loadList, sending],
  );

  const remove = useCallback(async () => {
    if (!activeId || busyAction) return;
    if (!window.confirm("Delete this conversation permanently?")) return;
    setBusyAction(true);
    try {
      await call(`/api/admin/conversations/${activeId}`, { method: "DELETE" });
      setActiveId(null);
      setActive(null);
      setMessages([]);
      void loadList();
    } catch (e) {
      setThreadError(e instanceof Error ? e.message : "Couldn't delete");
    } finally {
      setBusyAction(false);
    }
  }, [activeId, busyAction, loadList]);

  const logout = useCallback(async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }, [router]);

  const visitorWa = useMemo(() => {
    if (!active?.visitorPhone) return null;
    const digits = active.visitorPhone.replace(/[^\d]/g, "");
    return digits.length >= 8 ? `https://wa.me/${digits}` : null;
  }, [active]);

  const unreadTotal = counts?.unread ?? 0;
  useEffect(() => {
    document.title = unreadTotal > 0 ? `(${unreadTotal}) Inbox · Admin` : "Inbox · Admin";
  }, [unreadTotal]);

  return (
    <div className={styles.app} data-view={activeId ? "thread" : "list"} id="main-content">
      {/* ---------- top bar ---------- */}
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <img src={avatar} alt="" className={styles.brandAvatar} width={32} height={32} />
          <div className={styles.brandText}>
            <strong>Chat inbox</strong>
            <span>{name}</span>
          </div>
        </div>
        <div className={styles.topActions}>
          {health && !health.ai && (
            <span className={styles.warnPill} title="Set GROQ_API_KEY to enable AI replies">
              AI off
            </span>
          )}
          {health && !health.persistentDb && (
            <span className={styles.warnPill} title="Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN so chats persist">
              Temp DB
            </span>
          )}
          {health?.passwordSource === "env" && (
            <button
              type="button"
              className={`${styles.warnPill} ${styles.warnPillButton}`}
              onClick={() => setPasswordOpen(true)}
              title="You're using the password from your hosting settings. Set your own."
            >
              Set password
            </button>
          )}
          <ThemeToggle />
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setPasswordOpen(true)}
            title="Change password"
            aria-label="Change password"
          >
            <HiOutlineKey />
          </button>
          <a className={styles.iconButton} href="/" title="View site" aria-label="View site">
            <HiOutlineArrowTopRightOnSquare />
          </a>
          <button type="button" className={styles.iconButton} onClick={() => void logout()} title="Sign out" aria-label="Sign out">
            <HiOutlineArrowRightOnRectangle />
          </button>
        </div>
      </header>

      <div className={styles.layout}>
        {/* ---------- sidebar / list ---------- */}
        <aside className={styles.sidebar} aria-label="Conversations">
          <div className={styles.search}>
            <HiOutlineMagnifyingGlass aria-hidden="true" />
            <input
              type="search"
              placeholder="Search name, email, summary…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search conversations"
            />
          </div>

          <div className={styles.filters} role="tablist">
            {FILTERS.map((f) => {
              const n =
                f.key === "all"
                  ? counts?.all
                  : f.key === "needs_human"
                    ? counts?.needsHuman
                    : f.key === "open"
                      ? counts?.open
                      : counts?.closed;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.key}
                  className={styles.filter}
                  data-active={filter === f.key}
                  data-alert={f.key === "needs_human" && (counts?.needsHuman ?? 0) > 0}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                  {typeof n === "number" && <span className={styles.count}>{n}</span>}
                </button>
              );
            })}
          </div>

          <div className={styles.list}>
            {listError && <p className={styles.notice}>{listError}</p>}
            {!listError && loadingList && items.length === 0 && <p className={styles.notice}>Loading…</p>}
            {!listError && !loadingList && items.length === 0 && (
              <div className={styles.empty}>
                <HiOutlineInboxStack aria-hidden="true" />
                <p>No conversations {filter === "all" ? "yet" : "here"}.</p>
                <span>New chats from the website widget appear here in real time.</span>
              </div>
            )}
            {items.map((c) => (
              <button
                key={c.id}
                type="button"
                className={styles.item}
                data-active={c.id === activeId}
                data-unread={c.unread > 0}
                onClick={() => void openThread(c.id)}
              >
                <span className={styles.itemAvatar} data-mode={c.mode}>
                  {initials(c)}
                </span>
                <span className={styles.itemBody}>
                  <span className={styles.itemTop}>
                    <span className={styles.itemName}>{displayName(c)}</span>
                    <span className={styles.itemTime}>{timeAgo(c.lastMessageAt)}</span>
                  </span>
                  <span className={styles.itemPreview}>
                    {c.lastSender === "admin" ? "You: " : c.lastSender === "ai" ? "AI: " : ""}
                    {c.lastMessagePreview ?? ""}
                  </span>
                  <span className={styles.itemMeta}>
                    {c.status === "closed" ? (
                      <span className={styles.tag} data-tone="muted">
                        Closed
                      </span>
                    ) : c.mode === "human" ? (
                      <span className={styles.tag} data-tone="live">
                        ● You
                      </span>
                    ) : (
                      <span className={styles.tag} data-tone="ai">
                        ✦ AI
                      </span>
                    )}
                    {c.needsHuman && c.status === "open" && (
                      <span className={styles.tag} data-tone="warn">
                        Needs you
                      </span>
                    )}
                    {c.leadScore >= 60 && (
                      <span className={styles.tag} data-tone="lead">
                        Lead {c.leadScore}
                      </span>
                    )}
                    {c.intent && c.intent !== "other" && <span className={styles.intent}>{c.intent}</span>}
                  </span>
                </span>
                {c.unread > 0 && <span className={styles.unread}>{c.unread}</span>}
              </button>
            ))}
          </div>
        </aside>

        {/* ---------- thread ---------- */}
        <section className={styles.thread} aria-label="Conversation">
          {!activeId && (
            <div className={styles.placeholder}>
              <HiOutlineSparkles aria-hidden="true" />
              <h2>Pick a conversation</h2>
              <p>
                The AI assistant answers first. Reply here any time to take over, and the visitor sees you join
                instantly in the widget.
              </p>
            </div>
          )}

          {activeId && (
            <>
              <header className={styles.threadHeader}>
                <button
                  type="button"
                  className={styles.back}
                  onClick={() => {
                    setActiveId(null);
                    setActive(null);
                  }}
                  aria-label="Back to conversations"
                >
                  <HiOutlineArrowLeft />
                </button>
                <span className={styles.itemAvatar} data-mode={active?.mode ?? "ai"}>
                  {active ? initials(active) : "…"}
                </span>
                <div className={styles.threadTitle}>
                  <strong>{active ? displayName(active) : "Loading…"}</strong>
                  <span>
                    {active?.visitorEmail && (
                      <a href={`mailto:${active.visitorEmail}`}>
                        <HiOutlineEnvelope aria-hidden="true" /> {active.visitorEmail}
                      </a>
                    )}
                    {active?.visitorCompany && <em>{active.visitorCompany}</em>}
                    {active?.visitorPhone && <em>{active.visitorPhone}</em>}
                    {active && !active.visitorEmail && !active.visitorCompany && !active.visitorPhone && (
                      <em>No contact details yet</em>
                    )}
                  </span>
                </div>
                <div className={styles.threadActions}>
                  {active?.mode === "human" ? (
                    <button
                      type="button"
                      className={styles.action}
                      disabled={busyAction}
                      onClick={() => void patch({ mode: "ai" })}
                      title="Let the AI assistant answer again"
                    >
                      <HiOutlineCpuChip aria-hidden="true" /> <span>Hand back to AI</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.action}
                      data-primary
                      disabled={busyAction}
                      onClick={() => void patch({ mode: "human" })}
                      title="Pause the AI and reply yourself"
                    >
                      <HiOutlineHandRaised aria-hidden="true" /> <span>Take over</span>
                    </button>
                  )}
                  {active?.status === "closed" ? (
                    <button type="button" className={styles.action} disabled={busyAction} onClick={() => void patch({ status: "open" })}>
                      <HiOutlineCheckCircle aria-hidden="true" /> <span>Reopen</span>
                    </button>
                  ) : (
                    <button type="button" className={styles.action} disabled={busyAction} onClick={() => void patch({ status: "closed" })}>
                      <HiOutlineCheckCircle aria-hidden="true" /> <span>Close</span>
                    </button>
                  )}
                  {visitorWa && (
                    <a className={styles.action} href={visitorWa} target="_blank" rel="noopener noreferrer" title="WhatsApp the visitor">
                      <FaWhatsapp aria-hidden="true" /> <span>WhatsApp</span>
                    </a>
                  )}
                  <button type="button" className={styles.action} data-danger disabled={busyAction} onClick={() => void remove()} title="Delete">
                    <HiOutlineTrash aria-hidden="true" />
                  </button>
                </div>
              </header>

              {active && (active.summary || active.pageUrl) && (
                <div className={styles.summary}>
                  {active.summary && (
                    <p>
                      <HiOutlineSparkles aria-hidden="true" /> {active.summary}
                    </p>
                  )}
                  <span>
                    {active.intent && active.intent !== "other" && <b>{active.intent}</b>}
                    {active.leadScore > 0 && <b>lead score {active.leadScore}</b>}
                    {active.pageUrl && (
                      <a href={active.pageUrl} target="_blank" rel="noopener noreferrer" title="Page the visitor was on">
                        page: {active.pageUrl.replace(/^https?:\/\/[^/]+/, "") || "/"}
                      </a>
                    )}
                    {active.country && <b>{active.country}</b>}
                    <b>{timeAgo(active.createdAt) === "now" ? "started just now" : `started ${timeAgo(active.createdAt)} ago`}</b>
                  </span>
                </div>
              )}

              <div ref={bodyRef} className={styles.messages}>
                {messages.map((m) => {
                  if (m.sender === "system") {
                    return (
                      <div key={m.id} className={styles.system}>
                        {m.text}
                      </div>
                    );
                  }
                  const mine = m.sender !== "visitor";
                  return (
                    <div key={m.id} className={styles.msgRow} data-mine={mine}>
                      <div className={styles.msgLabel}>
                        {m.sender === "visitor" ? (
                          <>
                            <HiOutlineUserCircle aria-hidden="true" /> {active ? displayName(active) : "Visitor"}
                          </>
                        ) : m.sender === "admin" ? (
                          <>You</>
                        ) : (
                          <>
                            <HiOutlineSparkles aria-hidden="true" /> AI assistant
                          </>
                        )}
                        <time dateTime={m.createdAt}>{timeOf(m.createdAt)}</time>
                      </div>
                      <div className={styles.bubble} data-sender={m.sender}>
                        {m.text}
                      </div>
                      {m.options && m.options.length > 0 && (
                        <div className={styles.optionsRow} aria-label="Quick replies offered">
                          {m.options.map((o) => (
                            <span key={`${o.kind}:${o.label}`} className={styles.optionChip} data-kind={o.kind}>
                              {o.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {threadError && (
                  <p className={styles.notice} role="alert">
                    {threadError}
                  </p>
                )}
              </div>

              <div className={styles.composer}>
                {active?.mode !== "human" && (
                  <p className={styles.composerHint}>
                    <HiOutlineCpuChip aria-hidden="true" /> The AI is handling this chat. Sending a reply takes over
                    automatically.
                  </p>
                )}
                <div className={styles.quick}>
                  {QUICK_REPLIES.map((q) => (
                    <button key={q} type="button" className={styles.quickChip} onClick={() => setDraft(q)}>
                      {q.length > 42 ? `${q.slice(0, 42)}…` : q}
                    </button>
                  ))}
                  {whatsappLink && (
                    <button
                      type="button"
                      className={styles.quickChip}
                      onClick={() => setDraft(`Let's continue on WhatsApp: ${whatsappLink}`)}
                    >
                      Share my WhatsApp
                    </button>
                  )}
                </div>
                <form
                  className={styles.composerForm}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void reply(draft);
                  }}
                >
                  <textarea
                    ref={inputRef}
                    className={styles.input}
                    rows={1}
                    placeholder={`Reply as ${firstName}…`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void reply(draft);
                      }
                    }}
                    aria-label="Your reply"
                  />
                  <button type="submit" className={styles.send} disabled={!draft.trim() || sending} aria-label="Send reply">
                    <HiOutlinePaperAirplane />
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      <AdminPasswordDialog
        open={passwordOpen}
        usingDefault={health?.passwordSource === "env"}
        onClose={closePassword}
        onSaved={() => void loadList()}
      />
    </div>
  );
};
