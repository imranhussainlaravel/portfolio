"use client";

import { useRef, type CSSProperties } from "react";
import { useInView } from "./useInView";
import styles from "./SplitWords.module.scss";

type Props = {
  text: string;
  /** ms between words. */
  stagger?: number;
  className?: string;
};

/**
 * Heading text that rises in word by word when it scrolls into view. The
 * accessible name stays one plain string (aria-label); the animated words
 * are decorative copies.
 */
export const SplitWords = ({ text, stagger = 55, className }: Props) => {
  const ref = useRef<HTMLSpanElement>(null);
  const { armed, inView } = useInView(ref);
  const words = text.split(" ");
  return (
    <span
      ref={ref}
      className={`${styles.root} ${className ?? ""}`}
      data-armed={armed ? "true" : undefined}
      data-visible={inView ? "true" : undefined}
      role="text"
      aria-label={text}
    >
      {words.map((word, i) => (
        // The space must sit between the inline-block masks, not inside one,
        // or it collapses and the words run together.
        <span key={`${word}-${i}`} aria-hidden="true">
          <span className={styles.mask}>
            <span className={styles.word} style={{ "--i": i, "--stagger": `${stagger}ms` } as CSSProperties}>
              {word}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  );
};
