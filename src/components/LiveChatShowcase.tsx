"use client";

import { useEffect, useRef, useState } from "react";
import { HiOutlineArrowsRightLeft, HiOutlineBolt, HiOutlineChatBubbleLeftRight } from "react-icons/hi2";
import styles from "./LiveChatShowcase.module.scss";

type Msg =
  | { kind: "bot" | "visitor" | "agent"; text: string }
  | { kind: "system"; text: string };

type Frame = {
  /** How long this frame stays on screen before the next one. */
  hold: number;
  open: boolean;
  messages: Msg[];
  typing: "bot" | "agent" | null;
  /** Who is handling the conversation, shown in the chat header. */
  handler: "ai" | "agent";
  toast: string | null;
  /** Zoom the stage in on the chat to highlight what just happened. */
  zoom: boolean;
};

// The demo is a list of full frames, so every step is explicit and the loop
// can restart from frame 0 without any leftover state.
const build = (): Frame[] => {
  const m: Msg[] = [];
  const frames: Frame[] = [];
  const push = (f: Partial<Frame> & { hold: number }) =>
    frames.push({
      open: true,
      messages: [...m],
      typing: null,
      handler: "ai",
      toast: null,
      zoom: false,
      ...f,
    });

  // Exactly one zoom per loop: the camera fills the frame with Sara's reply.
  // Short closed beat, then straight into action so a fast scroll still catches it.
  push({ hold: 450, open: false });
  push({ hold: 550, typing: "bot" });
  m.push({ kind: "bot", text: "Hi! I'm the store assistant. How can I help today?" });
  push({ hold: 1200 });

  // Routine questions: the AI handles these on its own.
  m.push({ kind: "visitor", text: "Do you ship to Canada?" });
  push({ hold: 1000 });
  push({ hold: 900, typing: "bot" });
  m.push({ kind: "bot", text: "Yes. 3 to 5 business days, and free on orders over $80." });
  push({ hold: 1800 });
  m.push({ kind: "visitor", text: "And what's your return policy?" });
  push({ hold: 1000 });
  push({ hold: 900, typing: "bot" });
  m.push({ kind: "bot", text: "30-day returns with a free label. Refunds land in 2 to 3 days." });
  push({ hold: 1900 });

  // Buying intent: the AI captures the lead, then hands off.
  m.push({ kind: "visitor", text: "Nice. I need about 200 units for my company. Can I get a quote?" });
  push({ hold: 1200 });
  push({ hold: 900, typing: "bot" });
  m.push({ kind: "bot", text: "Absolutely. What's the best email to send the quote to?" });
  push({ hold: 1700 });
  m.push({ kind: "visitor", text: "dan@northwind.co" });
  push({ hold: 1000 });
  push({ hold: 1600, toast: "Lead detected · saved to CRM" });
  m.push({ kind: "system", text: "Handing off to Sara (Sales)" });
  push({ hold: 1100, handler: "agent", toast: "Lead detected · saved to CRM" });

  // Human agent takes over with full context.
  push({ hold: 900, handler: "agent", typing: "agent" });
  m.push({ kind: "agent", text: "Hi Dan, Sara here from Sales. 200 units qualifies for our volume pricing." });
  push({ hold: 1900, handler: "agent" });
  push({ hold: 800, handler: "agent", typing: "agent" });
  m.push({ kind: "agent", text: "When do you need them by? I'll have a quote in your inbox today." });
  // Let the bubble finish popping in before measuring it for the zoom.
  push({ hold: 700, handler: "agent" });
  push({ hold: 3600, handler: "agent", zoom: true });
  push({ hold: 1400, handler: "agent" });
  m.push({ kind: "visitor", text: "End of next month would be perfect." });
  push({ hold: 1100, handler: "agent" });
  push({ hold: 800, handler: "agent", typing: "agent" });
  m.push({ kind: "agent", text: "Done. Your quote is on its way to dan@northwind.co 📩" });
  push({ hold: 2200, handler: "agent" });
  push({ hold: 900, handler: "agent", open: false });
  return frames;
};

const FRAMES = build();
const IDLE = FRAMES[0];

// Global tempo. 1 = the holds as written; lower is faster. Typing indicators
// and the zoom keep their own feel because they are relative to this too.
const SPEED = 0.72;

/** The demo store's logo: a gradient tile with a speech-bubble "N" mark. */
const BrandMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="nw-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--brand-solid-strong)" />
        <stop offset="1" stopColor="var(--accent-solid-strong)" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="9" fill="url(#nw-grad)" />
    <path
      d="M7 9.5A2.5 2.5 0 0 1 9.5 7h13A2.5 2.5 0 0 1 25 9.5v9a2.5 2.5 0 0 1-2.5 2.5H14l-4.6 3.6c-.7.5-1.6 0-1.6-.8V21A2.5 2.5 0 0 1 7 18.5Z"
      fill="#fff"
      fillOpacity="0.95"
    />
    <path
      d="M11.5 17.5v-7l9 7v-7"
      fill="none"
      stroke="url(#nw-grad)"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * A coded, looping demo of the AI-Powered Live Chat project. A faded corner of
 * a webpage with the chat widget in it; the conversation (AI answers, lead
 * detected, human handoff) plays automatically whenever the section is on
 * screen, on desktop and mobile alike. Nothing is a video.
 */
export const LiveChatShowcase = () => {
  const [frame, setFrame] = useState<Frame>(IDLE);
  const [active, setActive] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useRef(false);

  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Reduced motion: show the finished conversation as a still image.
    if (reducedMotion.current) setFrame({ ...FRAMES[FRAMES.length - 2], toast: null, zoom: false });
  }, []);

  // Start the moment any part of the section is on screen (so it is already
  // moving by the time the reader's eye gets there); pause and reset only
  // when it has left the viewport entirely.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      setActive(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), {
      threshold: 0,
      rootMargin: "0px 0px 80px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion.current) return;
    if (!active) {
      setFrame(IDLE);
      return;
    }
    let i = 0;
    let timer: number;
    const tick = () => {
      setFrame(FRAMES[i]);
      timer = window.setTimeout(() => {
        i = (i + 1) % FRAMES.length;
        tick();
      }, FRAMES[i].hold * SPEED);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [frame]);

  // The zoom: measure the highlighted bubble and move the camera so that one
  // line fills the stage. Runs after the scroll effect above so the bubble is
  // measured where it will actually sit.
  useEffect(() => {
    const scene = sceneRef.current;
    const stage = stageRef.current;
    if (!scene || !stage) return;
    const target = bodyRef.current?.querySelector<HTMLElement>('[data-highlight="true"]');
    if (!frame.zoom || !target) {
      scene.style.transform = "";
      return;
    }
    const s = stage.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    // Fill the stage with the bubble: ~92% of its width, centred. The fade mask
    // is animated away at the same time (see .stage[data-zoom] in the SCSS) so
    // the left edge of the line is not washed out.
    const scale = Math.min((s.width * 0.92) / b.width, (s.height * 0.75) / b.height, 6);
    const targetX = s.left + s.width * 0.5;
    const targetY = s.top + s.height * 0.52;
    const sceneCx = s.left + s.width / 2;
    const sceneCy = s.top + s.height / 2;
    const bubbleCx = b.left + b.width / 2;
    const bubbleCy = b.top + b.height / 2;
    const tx = targetX - sceneCx - (bubbleCx - sceneCx) * scale;
    const ty = targetY - sceneCy - (bubbleCy - sceneCy) * scale;
    scene.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }, [frame]);

  const last = frame.messages.length - 1;

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      aria-labelledby="livechat-heading"
      data-active={active}
    >
      <div className={styles.copy}>
        <span className={styles.eyebrow}>Featured project</span>
        <h2 id="livechat-heading" className={styles.heading}>
          Live chat that answers first, then knows when to hand off
        </h2>
        <p className={styles.lead}>
          An embeddable chat widget backed by Laravel. AI handles the routine questions, the
          backend tracks every conversation, and the moment a visitor shows buying intent the lead
          is saved and a human takes over, so nothing valuable is lost when the tab closes.
        </p>
        <ul className={styles.points}>
          <li>
            <HiOutlineBolt aria-hidden="true" /> AI replies to common questions in seconds
          </li>
          <li>
            <HiOutlineChatBubbleLeftRight aria-hidden="true" /> Conversation state and messages
            persisted in Laravel
          </li>
          <li>
            <HiOutlineArrowsRightLeft aria-hidden="true" /> Intent detection, lead capture and
            human handoff
          </li>
        </ul>
        <a className={styles.link} href="/work/ai-powered-live-chat">
          Read the case study <span aria-hidden="true">→</span>
        </a>
      </div>

      {/* A corner of a webpage, fading out towards the top-left, with the widget in it.
          The outer stage holds the fade mask; the scene inside it is what zooms, so
          the edges stay soft even when the camera pushes in. */}
      <div ref={stageRef} className={styles.stage} aria-hidden="true" data-zoom={frame.zoom}>
        <div ref={sceneRef} className={styles.scene} data-zoom={frame.zoom}>
        <div className={styles.pageCorner}>
          <div className={styles.siteNav}>
            <BrandMark className={styles.siteLogo} />
            <span className={styles.siteName}>Northwind</span>
            <span className={styles.navLink} />
            <span className={styles.navLink} />
            <span className={styles.navLink} />
          </div>
          <div className={styles.skeleton}>
            <span className={styles.lineLg} />
            <span className={styles.lineMd} />
            <span className={styles.lineSm} />
            <div className={styles.cards}>
              <span />
              <span />
            </div>
          </div>
        </div>

        {frame.toast && (
          <div className={styles.toast}>
            <span className={styles.check}>✓</span> {frame.toast}
          </div>
        )}

        <div className={styles.widget} data-open={frame.open}>
          <div className={styles.chat}>
            <div className={styles.chatHeader} data-handler={frame.handler}>
              <span className={styles.chatAvatar}>
                {frame.handler === "ai" ? <BrandMark className={styles.chatLogo} /> : "S"}
                <span className={styles.online} />
              </span>
              <div className={styles.chatTitle}>
                <strong>{frame.handler === "ai" ? "Northwind Support" : "Sara · Northwind Sales"}</strong>
                <small>{frame.handler === "ai" ? "AI assistant · replies instantly" : "Human agent · online now"}</small>
              </div>
              <span className={styles.pill}>{frame.handler === "ai" ? "✦ AI" : "● Live"}</span>
            </div>
            <div ref={bodyRef} className={styles.chatBody}>
              {frame.messages.map((msg, i) => {
                if (msg.kind === "system") {
                  return (
                    <div key={i} className={styles.system}>
                      <HiOutlineArrowsRightLeft /> {msg.text}
                    </div>
                  );
                }
                const bubble = (
                  <div
                    className={styles.bubble}
                    data-kind={msg.kind}
                    data-highlight={frame.zoom && i === last && msg.kind !== "visitor"}
                  >
                    {msg.text}
                  </div>
                );
                if (msg.kind === "visitor") {
                  return (
                    <div key={i} className={styles.rowMe}>
                      {bubble}
                    </div>
                  );
                }
                return (
                  <div key={i} className={styles.row}>
                    <span className={styles.avatarSm} data-kind={msg.kind}>
                      {msg.kind === "bot" ? <BrandMark className={styles.avatarLogo} /> : "S"}
                    </span>
                    {bubble}
                  </div>
                );
              })}
              {frame.typing && (
                <div className={styles.row}>
                  <span className={styles.avatarSm} data-kind={frame.typing}>
                    {frame.typing === "bot" ? <BrandMark className={styles.avatarLogo} /> : "S"}
                  </span>
                  <div className={styles.typing} data-kind={frame.typing}>
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}
            </div>
            <div className={styles.chatInput}>
              <span>Type a message…</span>
            </div>
            <div className={styles.chatFoot}>🔒 Secure · Powered by Laravel</div>
          </div>
          <div className={styles.launcher}>
            <HiOutlineChatBubbleLeftRight />
          </div>
        </div>
        </div>
      </div>
    </section>
  );
};
