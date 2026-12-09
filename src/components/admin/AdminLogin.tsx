"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { HiOutlineArrowRight, HiOutlineLockClosed } from "react-icons/hi2";
import styles from "./AdminLogin.module.scss";

type Props = { name: string; avatar: string };

export const AdminLogin = ({ name, avatar }: Props) => {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page} id="main-content">
      <form className={styles.card} onSubmit={submit}>
        <img src={avatar} alt="" className={styles.avatar} width={56} height={56} />
        <h1 className={styles.title}>Chat inbox</h1>
        <p className={styles.subtitle}>{name} · admin access</p>

        <label htmlFor="admin-password" className={styles.label}>
          Password
        </label>
        <div className={styles.inputWrap}>
          <HiOutlineLockClosed aria-hidden="true" />
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            className={styles.input}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            required
          />
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className={styles.button} disabled={!password || busy}>
          {busy ? "Signing in…" : "Sign in"} <HiOutlineArrowRight aria-hidden="true" />
        </button>

        <a className={styles.back} href="/">
          ← Back to the site
        </a>
      </form>
    </main>
  );
};
