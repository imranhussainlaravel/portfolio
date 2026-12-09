"use client";

import { useEffect, useRef, useState } from "react";
import { HiOutlineLockClosed, HiOutlineXMark } from "react-icons/hi2";
import styles from "./AdminPasswordDialog.module.scss";

type Props = {
  open: boolean;
  /** True when the login still uses the password from the hosting env vars. */
  usingDefault: boolean;
  onClose: () => void;
  onSaved: () => void;
};

const MIN = 8;

export const AdminPasswordDialog = ({ open, usingDefault, onClose, onSaved }: Props) => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setError(null);
    setDone(false);
    const t = setTimeout(() => firstRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const mismatch = confirm.length > 0 && next !== confirm;
  const tooShort = next.length > 0 && next.length < MIN;
  const canSubmit = current.length > 0 && next.length >= MIN && next === confirm && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not change the password.");
        return;
      }
      setDone(true);
      onSaved();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <form
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pw-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <HiOutlineXMark />
        </button>
        <div className={styles.icon}>
          <HiOutlineLockClosed aria-hidden="true" />
        </div>
        <h2 id="pw-title" className={styles.title}>
          {usingDefault ? "Set your admin password" : "Change admin password"}
        </h2>
        <p className={styles.text}>
          {usingDefault
            ? "You signed in with the password from your hosting settings. Choose your own here; it is saved securely in the database and used from now on."
            : "Other signed-in devices will be logged out after the change."}
        </p>

        {done ? (
          <>
            <p className={styles.ok} role="status">
              Password updated. Use the new one next time you sign in.
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={onClose}>
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <label className={styles.label} htmlFor="pw-current">
              Current password
            </label>
            <input
              id="pw-current"
              ref={firstRef}
              className={styles.input}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />

            <label className={styles.label} htmlFor="pw-next">
              New password <span className={styles.hint}>(at least {MIN} characters)</span>
            </label>
            <input
              id="pw-next"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              aria-invalid={tooShort || undefined}
              required
            />

            <label className={styles.label} htmlFor="pw-confirm">
              Confirm new password
            </label>
            <input
              id="pw-confirm"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={mismatch || undefined}
              required
            />

            {(mismatch || tooShort || error) && (
              <p className={styles.error} role="alert">
                {error ?? (tooShort ? `Use at least ${MIN} characters.` : "The two passwords don't match.")}
              </p>
            )}

            <div className={styles.actions}>
              <button type="button" className={styles.ghost} onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className={styles.primary} disabled={!canSubmit}>
                {busy ? "Saving…" : "Save password"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
};
