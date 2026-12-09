import { HiOutlineArrowPath, HiOutlineCreditCard, HiOutlineShieldCheck } from "react-icons/hi2";
import { WebhookDemo } from "./WebhookDemo";
import styles from "./BillingShowcase.module.scss";

/**
 * Second "show, don't tell" block: the billing engine. A replayed production
 * log of a Stripe webhook endpoint on one side, the four guarantees it gives
 * on the other.
 */
export const BillingShowcase = () => (
  <section className={styles.section} aria-labelledby="billing-heading">
    <div className={styles.demo}>
      <WebhookDemo />
    </div>
    <div className={styles.copy}>
      <span className={styles.eyebrow}>Billing engine</span>
      <h2 id="billing-heading" className={styles.heading}>
        Stripe webhooks that never double-charge
      </h2>
      <p className={styles.lead}>
        Payments are where backend mistakes cost real money. This is what my webhook endpoints do
        on every event, replayed from a production-style log: verify, de-duplicate, hand the work
        to a queue, retry with backoff, and pay partners out through Stripe Connect.
      </p>
      <ul className={styles.points}>
        <li>
          <HiOutlineShieldCheck aria-hidden="true" />
          <span>
            <strong>Verified and idempotent.</strong> Signature checked, every event id stored, so a
            redelivery is a safe no-op.
          </span>
        </li>
        <li>
          <HiOutlineArrowPath aria-hidden="true" />
          <span>
            <strong>Queued with retries.</strong> The endpoint answers in milliseconds; slow work
            and failed payments are retried with exponential backoff.
          </span>
        </li>
        <li>
          <HiOutlineCreditCard aria-hidden="true" />
          <span>
            <strong>Connect payouts and proration.</strong> Marketplace splits, plan changes, trials
            and coupons handled as one transactional ledger.
          </span>
        </li>
      </ul>
      <div className={styles.links}>
        <a className={styles.link} href="/blog/idempotent-webhook-handling-laravel">
          How I handle webhooks <span aria-hidden="true">→</span>
        </a>
        <a className={styles.link} href="/blog/stripe-connect-laravel-platform-payments">
          Stripe Connect write-up <span aria-hidden="true">→</span>
        </a>
      </div>
    </div>
  </section>
);
