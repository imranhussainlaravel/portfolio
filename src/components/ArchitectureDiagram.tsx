import styles from "./ArchitectureDiagram.module.scss";

type Node = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub?: string;
  tone?: "brand" | "accent" | "neutral" | "ext";
};

type Edge = {
  from: string;
  to: string;
  label?: string;
  /** Dashed line flowing backwards (e.g. a webhook coming in). */
  back?: boolean;
};

const NODES: Node[] = [
  { id: "web", x: 20, y: 40, w: 120, h: 54, title: "Web app", sub: "React / Next.js", tone: "neutral" },
  { id: "mobile", x: 20, y: 150, w: 120, h: 54, title: "Mobile app", sub: "REST client", tone: "neutral" },
  { id: "api", x: 220, y: 72, w: 170, h: 92, title: "Laravel API", sub: "Auth · Validation · Services · Policies", tone: "brand" },
  { id: "queue", x: 470, y: 30, w: 130, h: 54, title: "Redis queue", sub: "jobs · retries · backoff", tone: "accent" },
  { id: "workers", x: 650, y: 30, w: 130, h: 54, title: "Workers", sub: "Horizon supervisors", tone: "accent" },
  { id: "db", x: 470, y: 180, w: 130, h: 54, title: "MySQL", sub: "indexed · transactional", tone: "brand" },
  { id: "stripe", x: 650, y: 130, w: 130, h: 44, title: "Stripe", sub: "Connect · billing", tone: "ext" },
  { id: "ext", x: 650, y: 198, w: 130, h: 44, title: "Twilio · S3 · Firebase", tone: "ext" },
];

const EDGES: Edge[] = [
  { from: "web", to: "api", label: "HTTPS · JSON" },
  { from: "mobile", to: "api" },
  { from: "api", to: "queue", label: "dispatch" },
  { from: "queue", to: "workers" },
  { from: "api", to: "db", label: "Eloquent" },
  { from: "workers", to: "stripe", label: "API calls" },
  { from: "workers", to: "ext" },
  { from: "stripe", to: "api", label: "webhooks", back: true },
];

const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));

// Edges leave from the right-middle of the source and enter the left-middle of
// the target, drawn as a smooth S-curve. Backwards edges leave from the bottom.
const pathFor = (e: Edge) => {
  const a = byId[e.from];
  const b = byId[e.to];
  if (e.back) {
    const x1 = a.x + a.w / 2;
    const y1 = a.y + a.h;
    const x2 = b.x + b.w;
    const y2 = b.y + b.h - 10;
    const midY = Math.max(y1, y2) + 60;
    return `M ${x1} ${y1} C ${x1} ${midY}, ${x2 + 60} ${midY}, ${x2} ${y2}`;
  }
  const x1 = a.x + a.w;
  const y1 = a.y + a.h / 2;
  const x2 = b.x;
  const y2 = b.y + b.h / 2;
  const dx = (x2 - x1) / 2;
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
};

const labelPos = (e: Edge) => {
  const a = byId[e.from];
  const b = byId[e.to];
  if (e.back) {
    return { x: (a.x + a.w / 2 + b.x + b.w) / 2 + 30, y: Math.max(a.y + a.h, b.y + b.h) + 52 };
  }
  return { x: (a.x + a.w + b.x) / 2, y: (a.y + a.h / 2 + b.y + b.h / 2) / 2 - 8 };
};

/**
 * The shape of the systems I build, as one animated diagram. Pure SVG + CSS:
 * the dashes flow along each edge so the data path reads at a glance.
 */
export const ArchitectureDiagram = () => (
  <figure className={styles.figure}>
    <div className={styles.scroll}>
      <svg viewBox="0 0 800 300" className={styles.svg} role="img" aria-labelledby="arch-title arch-desc">
        <title id="arch-title">Typical architecture of a system I build</title>
        <desc id="arch-desc">
          Web and mobile clients call a Laravel REST API. The API writes to MySQL and dispatches jobs
          to a Redis queue processed by workers, which call Stripe, Twilio, S3 and Firebase. Stripe
          sends webhooks back to the API.
        </desc>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className={styles.arrowHead} />
          </marker>
        </defs>

        {EDGES.map((e) => (
          <g key={`${e.from}-${e.to}`} className={styles.edge} data-back={e.back}>
            <path d={pathFor(e)} className={styles.edgeBase} markerEnd="url(#arrow)" />
            <path d={pathFor(e)} className={styles.edgeFlow} />
            {e.label && (
              <text {...labelPos(e)} className={styles.edgeLabel} textAnchor="middle">
                {e.label}
              </text>
            )}
          </g>
        ))}

        {NODES.map((n) => (
          <g key={n.id} className={styles.node} data-tone={n.tone ?? "neutral"}>
            <rect x={n.x} y={n.y} width={n.w} height={n.h} rx="10" className={styles.nodeBox} />
            <text x={n.x + n.w / 2} y={n.y + (n.sub ? n.h / 2 - 4 : n.h / 2 + 4)} textAnchor="middle" className={styles.nodeTitle}>
              {n.title}
            </text>
            {n.sub && (
              <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 14} textAnchor="middle" className={styles.nodeSub}>
                {n.sub}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
    <figcaption className={styles.caption}>
      The shape most of my projects take: a Laravel API in the middle, everything slow or
      third-party pushed to queues, and webhooks handled idempotently on the way back in.
    </figcaption>
  </figure>
);
