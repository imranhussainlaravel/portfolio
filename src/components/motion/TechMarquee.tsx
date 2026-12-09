import styles from "./TechMarquee.module.scss";

const DEFAULT_ITEMS = [
  "Laravel",
  "PHP 8",
  "MySQL",
  "Redis",
  "Stripe Connect",
  "REST APIs",
  "React",
  "Next.js",
  "TypeScript",
  "Docker",
  "Queues & Jobs",
  "Webhooks",
  "Multi-tenancy",
  "PHPUnit",
  "CI/CD",
  "AWS S3",
  "Twilio",
  "Firebase",
];

type Props = { items?: string[]; label?: string };

/**
 * Infinite horizontal strip of the stack. Pure CSS: the list is rendered
 * twice and translated by half its width, so the loop is seamless. Pauses on
 * hover and becomes a static wrapped list for reduced-motion visitors.
 */
export const TechMarquee = ({ items = DEFAULT_ITEMS, label = "Technologies I work with" }: Props) => (
  <div className={styles.marquee} aria-label={label} role="list">
    <div className={styles.track}>
      {[0, 1].map((copy) => (
        <ul key={copy} className={styles.list} aria-hidden={copy === 1 || undefined}>
          {items.map((item) => (
            <li key={`${copy}-${item}`} className={styles.item} role={copy === 0 ? "listitem" : undefined}>
              <span className={styles.dot} aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      ))}
    </div>
  </div>
);
