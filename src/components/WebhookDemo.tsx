"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./WebhookDemo.module.scss";

type Line = {
  kind: "req" | "ok" | "info" | "job" | "warn" | "retry" | "money";
  text: string;
  /** Pause after this line, in ms. */
  hold: number;
};

// One "day" in the life of a billing webhook endpoint. Each line is something
// the real code does; the ids are made up.
const SCRIPT: Line[] = [
  { kind: "req", text: "POST /webhooks/stripe  ·  checkout.session.completed  ·  evt_3QkT9a", hold: 700 },
  { kind: "ok", text: "Signature verified  (Stripe-Signature, t=1733762105, tolerance 300s)", hold: 650 },
  { kind: "ok", text: "Idempotency: evt_3QkT9a not seen before → lock acquired", hold: 650 },
  { kind: "job", text: "Dispatched ProvisionSubscription to queue [billing]  ·  202 in 38 ms", hold: 900 },
  { kind: "info", text: "sub_1QkTAb activated  ·  plan Pro  ·  trial ends in 14 days", hold: 1400 },

  { kind: "req", text: "POST /webhooks/stripe  ·  invoice.payment_failed  ·  evt_3QkU2c", hold: 700 },
  { kind: "ok", text: "Signature verified  ·  idempotency lock acquired", hold: 600 },
  { kind: "retry", text: "Payment retry scheduled: attempt 1/3 in 1h (exponential backoff)", hold: 800 },
  { kind: "job", text: "Queued DunningEmail → customer notified, card update link included", hold: 1400 },

  { kind: "req", text: "POST /webhooks/stripe  ·  checkout.session.completed  ·  evt_3QkT9a  (redelivery)", hold: 700 },
  { kind: "warn", text: "Duplicate delivery detected → already processed, returned 200, no side effects", hold: 1500 },

  { kind: "req", text: "POST /webhooks/stripe  ·  payment_intent.succeeded  ·  evt_3QkV7d", hold: 700 },
  { kind: "ok", text: "Signature verified  ·  idempotency lock acquired", hold: 600 },
  { kind: "money", text: "Connect transfer tr_1QkV8e  ·  $1,240.00 → acct_partner_42  ·  platform fee 8%", hold: 900 },
  { kind: "info", text: "Ledger entry written in one DB transaction  ·  invoice PDF queued", hold: 2200 },
];

const PREFIX: Record<Line["kind"], string> = {
  req: "→",
  ok: "✓",
  info: "•",
  job: "⚙",
  warn: "⚠",
  retry: "↻",
  money: "$",
};

/**
 * A terminal that replays what a production Stripe webhook endpoint does:
 * verify, de-duplicate, queue, retry, pay out. Plays while on screen, loops.
 */
export const WebhookDemo = () => {
  const [count, setCount] = useState(0);
  const [active, setActive] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(SCRIPT.length);
      return;
    }
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    let i = 0;
    let timer: number;
    const tick = () => {
      i += 1;
      setCount(i);
      const hold = i >= SCRIPT.length ? 2600 : SCRIPT[i - 1].hold;
      timer = window.setTimeout(() => {
        if (i >= SCRIPT.length) {
          i = 0;
          setCount(0);
          timer = window.setTimeout(tick, 500);
        } else {
          tick();
        }
      }, hold);
    };
    setCount(0);
    timer = window.setTimeout(tick, 400);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [count]);

  const lines = SCRIPT.slice(0, count);

  return (
    <div ref={rootRef} className={styles.terminal} aria-label="Stripe webhook handling, replayed">
      <div className={styles.bar}>
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.title}>laravel.log — billing worker</span>
        <span className={styles.live} data-active={active}>
          {active ? "LIVE" : "PAUSED"}
        </span>
      </div>
      <div ref={bodyRef} className={styles.body}>
        {lines.map((line, i) => (
          <div key={i} className={styles.line} data-kind={line.kind}>
            <span className={styles.time}>
              {String(9).padStart(2, "0")}:{String(14 + Math.floor(i / 4)).padStart(2, "0")}:
              {String((i * 7) % 60).padStart(2, "0")}
            </span>
            <span className={styles.prefix}>{PREFIX[line.kind]}</span>
            <span className={styles.text}>{line.text}</span>
          </div>
        ))}
        <div className={styles.cursorLine}>
          <span className={styles.cursor} />
        </div>
      </div>
    </div>
  );
};
