"use client";

import { useEffect, useRef } from "react";
import styles from "./HeroGlow.module.scss";

/**
 * Two soft colour blobs behind the hero. They drift on their own (CSS) and
 * slide upward slightly faster than the page as you scroll, a cheap parallax
 * that only touches transform.
 */
export const HeroGlow = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      el.style.setProperty("--scroll", `${Math.min(window.scrollY, 1200)}px`);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className={styles.glow} aria-hidden="true">
      <span className={styles.a} />
      <span className={styles.b} />
    </div>
  );
};
