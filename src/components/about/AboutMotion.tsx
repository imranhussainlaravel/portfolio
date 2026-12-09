"use client";

import { useEffect } from "react";

/**
 * Scroll-in reveals for the About page. Everything is visible in the server
 * HTML; only once JS runs do we hide `[data-reveal]` blocks and fade them in
 * as they enter the viewport, so a failed script never leaves the page blank.
 * Honours prefers-reduced-motion by doing nothing at all.
 */
export const AboutMotion = () => {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-about-root]");
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    let pending = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    root.dataset.animate = "true";

    // Show every block whose top edge is above the reveal line. That covers
    // what is on screen at load, and anything the visitor jumped past (table
    // of contents links, fast scrolling), so nothing stays hidden above you.
    const sweep = () => {
      const line = window.innerHeight * 0.92;
      pending = pending.filter((el) => {
        if (el.getBoundingClientRect().top < line) {
          el.dataset.visible = "true";
          io.unobserve(el);
          return false;
        }
        return true;
      });
      if (pending.length === 0) teardown();
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) sweep();
      },
      { threshold: 0.05, rootMargin: "0px 0px -8% 0px" },
    );

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        sweep();
      });
    };
    const teardown = () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };

    pending.forEach((el) => io.observe(el));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onScroll);
    sweep();
    return teardown;
  }, []);

  return null;
};
