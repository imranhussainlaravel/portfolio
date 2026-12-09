"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { useInView } from "./useInView";
import styles from "./Reveal.module.scss";

type Variant = "up" | "left" | "right" | "scale" | "blur";

type Props = {
  children: ReactNode;
  variant?: Variant;
  /** Extra delay in ms, e.g. index * 80 for staggered lists. */
  delay?: number;
  className?: string;
  style?: CSSProperties;
  as?: "div" | "section" | "li" | "span";
};

/**
 * Scroll-in wrapper. The server HTML is fully visible; once hydrated the
 * block hides until it enters the viewport, then animates in. Honours
 * prefers-reduced-motion by showing immediately.
 */
export const Reveal = ({ children, variant = "up", delay = 0, className, style, as = "div" }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const { armed, inView } = useInView(ref);
  const Tag = as;
  return (
    <Tag
      // The element type is one of a few known tags; the ref type is close enough for all of them.
      ref={ref as never}
      className={`${styles.reveal} ${className ?? ""}`}
      data-variant={variant}
      data-armed={armed ? "true" : undefined}
      data-visible={inView ? "true" : undefined}
      style={{ ...style, "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
};
