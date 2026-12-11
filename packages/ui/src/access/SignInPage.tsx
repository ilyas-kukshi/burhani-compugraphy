import type { ReactNode } from "react";
import styles from "./SignInPage.module.css";

export interface SignInPageProps {
  /** The host's sign-in button (Google's on the website). */
  button: ReactNode;
  /** Why the last attempt didn't work, e.g. the no-access message. */
  problem?: string | undefined;
  /** Shown while a sign-in is being checked. */
  busy?: boolean;
  /** "page": the whole screen. "dialog": over the current page when a sign-in ended mid-work. */
  variant?: "page" | "dialog";
}

/** Sign in (spec 0003): one Google button; only people added by the owner get in. */
export function SignInPage({ button, problem, busy = false, variant = "page" }: SignInPageProps) {
  const card = (
    <section className={styles.card} aria-labelledby="sign-in-title" aria-busy={busy || undefined}>
      <p className={styles.wordmark}>
        Burhani <span>Compugraphy</span>
      </p>
      <h1 id="sign-in-title" className={styles.title}>
        {variant === "dialog" ? "Sign in again to continue" : "Sign in"}
      </h1>
      {variant === "dialog" && <p className={styles.note}>Your sign-in ended. What you typed is kept and will be saved after you sign in.</p>}
      <div className={styles.button}>{busy ? <p className={styles.note}>Signing in…</p> : button}</div>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <p className={styles.note}>Only people added by the owner can sign in.</p>
    </section>
  );
  if (variant === "dialog") {
    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="sign-in-title">
        {card}
      </div>
    );
  }
  return <main className={styles.page}>{card}</main>;
}
