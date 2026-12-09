"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./HeroStats.module.scss";

type Stat = {
  value: number;
  suffix?: string;
  label: string;
};

type HeroStatsProps = {
  stats: Stat[];
  /** IANA time zone for the live clock, e.g. "Asia/Karachi". */
  timeZone: string;
  city: string;
  overlap: string;
};

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * A row of facts under the hero. Numbers count up the first time the row
 * scrolls into view; the last cell is a live clock in the owner's time zone
 * so a recruiter can see at a glance whether you are awake right now.
 */
export const HeroStats = ({ stats, timeZone, city, overlap }: HeroStatsProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [time, setTime] = useState<string | null>(null);

  // Count-up, driven by one requestAnimationFrame loop for all cells.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const duration = 1400;
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          setProgress(easeOut(t));
          if (t < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  // Live clock. Rendered only on the client so server and client HTML match.
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
    const tick = () => setTime(fmt.format(new Date()));
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  return (
    <div ref={ref} className={styles.row} role="list" aria-label="At a glance">
      {stats.map((stat) => (
        <div key={stat.label} className={styles.cell} role="listitem">
          <span className={styles.value}>
            {Math.round(stat.value * progress)}
            {stat.suffix}
          </span>
          <span className={styles.label}>{stat.label}</span>
        </div>
      ))}
      <div className={styles.cell} role="listitem">
        <span className={styles.value} suppressHydrationWarning>
          <span className={styles.pulse} aria-hidden="true" />
          {time ?? "--:--"}
        </span>
        <span className={styles.label}>
          {city} local · {overlap}
        </span>
      </div>
    </div>
  );
};
