"use client";

import { useRef } from "react";
import styles from "./HeroTitle.module.scss";

type HeroTitleProps = {
  text: string;
};

/**
 * Headline with a cursor-following light: a brand→accent gradient shows
 * through the letters around the pointer while the rest stays solid. Built
 * as two stacked copies of the same text (solid base + gradient overlay that
 * is masked to a circle at the pointer), so the <h1> stays one plain string
 * for SEO and screen readers. Touch devices get a slow automatic sweep.
 */
export const HeroTitle = ({ text }: HeroTitleProps) => {
  const ref = useRef<HTMLSpanElement>(null);

  const onMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  return (
    <span ref={ref} className={styles.root} onPointerMove={onMove}>
      <span className={styles.base}>{text}</span>
      <span className={styles.light} aria-hidden="true">
        {text}
      </span>
    </span>
  );
};
