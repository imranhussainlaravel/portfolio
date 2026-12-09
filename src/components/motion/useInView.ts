"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Scroll-in state for one element.
 *
 *  - `armed` turns true after hydration. CSS should only hide the element
 *    while armed, so the server HTML (and any visitor without JS) sees it.
 *  - `inView` turns true once the element has entered the viewport, or at
 *    once when it is already on screen at mount, when the visitor prefers
 *    reduced motion, or when IntersectionObserver is missing.
 *
 * Both flip in the same commit for on-screen elements, so nothing flashes.
 */
export function useInView(ref: RefObject<HTMLElement | null>, rootMargin = "0px 0px -10% 0px"): { armed: boolean; inView: boolean } {
  const [state, setState] = useState({ armed: false, inView: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setState({ armed: true, inView: true });
      return;
    }
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
      setState({ armed: true, inView: true });
      return;
    }
    setState({ armed: true, inView: false });
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState({ armed: true, inView: true });
          io.disconnect();
        }
      },
      { threshold: 0.08, rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);

  return state;
}
