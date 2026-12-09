"use client";

import { useEffect, useRef } from "react";
import type { IconType } from "react-icons";
import {
  HiOutlineArrowsRightLeft,
  HiOutlineBolt,
  HiOutlineBuildingOffice2,
  HiOutlineCodeBracketSquare,
  HiOutlineCreditCard,
  HiOutlineServerStack,
} from "react-icons/hi2";
import { openChat } from "@/components/ChatWidget";
import styles from "./Services.module.scss";

type Service = {
  icon: IconType;
  title: string;
  description: string;
  tags: string[];
};

const services: Service[] = [
  {
    icon: HiOutlineServerStack,
    title: "Laravel Backend & REST APIs",
    description:
      "Clean, tested APIs for web and mobile apps: authentication, roles and permissions, validation, and versioned endpoints your frontend team will enjoy using.",
    tags: ["Laravel", "PHP 8", "REST", "PHPUnit"],
  },
  {
    icon: HiOutlineBuildingOffice2,
    title: "Multi-Tenant SaaS Platforms",
    description:
      "SaaS products built to grow: tenant-scoped data, per-company roles, plans and limits, admin panels, and the boring-but-critical parts done right.",
    tags: ["Multi-tenancy", "MySQL", "Redis"],
  },
  {
    icon: HiOutlineCreditCard,
    title: "Stripe & Payment Integration",
    description:
      "Subscriptions, trials, proration, coupons and marketplace payouts with Stripe Connect, with webhook handling that never charges twice.",
    tags: ["Stripe", "Stripe Connect", "Webhooks"],
  },
  {
    icon: HiOutlineCodeBracketSquare,
    title: "Full-Stack Web Apps",
    description:
      "End-to-end features: Laravel API underneath, React or Next.js dashboard on top, shipped as one piece from database design to production.",
    tags: ["React", "Next.js", "TypeScript"],
  },
  {
    icon: HiOutlineArrowsRightLeft,
    title: "Integrations & Automation",
    description:
      "Connect your app to the services it depends on, such as Twilio, Firebase, AWS S3 and CRMs, with queues and retries so a slow API never breaks your users' flow.",
    tags: ["Queues", "Twilio", "AWS S3"],
  },
  {
    icon: HiOutlineBolt,
    title: "Performance & Legacy Upgrades",
    description:
      "Slow queries indexed, N+1s removed, and old CodeIgniter or plain-PHP code moved to modern Laravel step by step, without a risky big-bang rewrite.",
    tags: ["Query tuning", "CodeIgniter → Laravel"],
  },
];

export const Services = () => {
  const gridRef = useRef<HTMLDivElement>(null);

  // Cards start visible in the server HTML. Only once JS is running do we mark
  // the grid as "animate" (hiding cards) and reveal each one as it scrolls in,
  // so a failed script can never leave the section blank.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    grid.dataset.animate = "true";
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.visible = "true";
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    grid.querySelectorAll<HTMLElement>("[data-card]").forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  // Feed the pointer position to CSS so the spotlight follows the cursor.
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    card.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <section className={styles.section} aria-labelledby="services-heading">
      <div className={styles.header}>
        <span className={styles.eyebrow}>Services</span>
        <h2 id="services-heading" className={styles.heading}>
          What I can build for you
        </h2>
        <p className={styles.lead}>
          From a single API to a full SaaS platform, these are the problems I solve most often.
        </p>
      </div>

      <div ref={gridRef} className={styles.grid}>
        {services.map((service, i) => {
          const Icon = service.icon;
          return (
            <article
              key={service.title}
              data-card
              className={styles.card}
              style={{ "--delay": `${i * 70}ms` } as React.CSSProperties}
              onPointerMove={handlePointerMove}
            >
              <div className={styles.iconWrap} aria-hidden="true">
                <Icon className={styles.icon} />
              </div>
              <h3 className={styles.title}>{service.title}</h3>
              <p className={styles.description}>{service.description}</p>
              <ul className={styles.tags} aria-label="Technologies">
                {service.tags.map((tag) => (
                  <li key={tag} className={styles.tag}>
                    {tag}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={styles.cta}
                onClick={() => openChat(`Hi Imran, I'm interested in: ${service.title}.`)}
              >
                Discuss this <span className={styles.arrow} aria-hidden="true">→</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
};
