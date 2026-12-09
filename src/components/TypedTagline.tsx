"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./TypedTagline.module.scss";

type TypedTaglineProps = {
  prefix: string;
  phrases: string[];
};

const TYPE_MS = 42;
const DELETE_MS = 22;
const HOLD_MS = 2000;
const GAP_MS = 350;

/**
 * "I build ____": the blank types out one concrete thing after another, with a
 * blinking caret. The full first phrase is in the server HTML so the line
 * reads correctly without JS, and users who prefer reduced motion see that
 * phrase as static text.
 */
export const TypedTagline = ({ prefix, phrases }: TypedTaglineProps) => {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(phrases[0] ?? "");
  const [animate, setAnimate] = useState(false);
  // Mirror of `shown` that the timer chain can read synchronously.
  const shownRef = useRef(phrases[0] ?? "");
  const phrasesRef = useRef(phrases);
  phrasesRef.current = phrases;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setAnimate(true);
  }, []);

  useEffect(() => {
    if (!animate) return;
    const list = phrasesRef.current;
    const target = list[index] ?? "";
    let timer = 0;

    const setText = (text: string) => {
      shownRef.current = text;
      setShown(text);
    };
    const advance = () => setIndex((i) => (i + 1) % list.length);

    const typeNext = () => {
      const current = shownRef.current;
      if (current.length >= target.length) {
        timer = window.setTimeout(advance, HOLD_MS);
        return;
      }
      setText(target.slice(0, current.length + 1));
      // Slight randomness so it feels typed, not metronomic.
      timer = window.setTimeout(typeNext, TYPE_MS + Math.random() * 40);
    };

    const deleteNext = () => {
      const current = shownRef.current;
      if (current.length === 0) {
        timer = window.setTimeout(typeNext, GAP_MS);
        return;
      }
      setText(current.slice(0, -1));
      timer = window.setTimeout(deleteNext, DELETE_MS);
    };

    // First run: the phrase is already fully shown, so just hold, then move on.
    // Later runs: clear whatever is on screen, then type the new target.
    if (shownRef.current === target) {
      timer = window.setTimeout(advance, HOLD_MS);
    } else {
      deleteNext();
    }

    return () => window.clearTimeout(timer);
  }, [animate, index]);

  return (
    <p className={styles.line} aria-live="off">
      <span className={styles.prefix}>{prefix} </span>
      <span className={styles.typed}>{shown}</span>
      <span className={styles.caret} data-animate={animate} aria-hidden="true" />
      {/* Screen readers get the whole list once, not a stream of partial words. */}
      <span className={styles.srOnly}>{phrases.join(", ")}</span>
    </p>
  );
};
