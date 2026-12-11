import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@bc/contracts";
import { ApiNoAccessError, ApiSignInRequired, ApiUnavailableError, type ApiClient } from "@bc/api-client";
import { Button } from "../components/Button";
import { canFrom, SessionContext, type SessionValue } from "./SessionContext";
import { SignInPage } from "./SignInPage";
import styles from "./SessionProvider.module.css";

export interface SessionProviderProps {
  api: ApiClient;
  /** Renders the host's sign-in button (Google's on the website); it calls onCredential with Google's token. */
  signInButton: (onCredential: (credential: string) => void) => ReactNode;
  /** True while a request is taking long because the free server is waking up. */
  waking?: boolean;
  children: ReactNode;
}

type State = { status: "checking" } | { status: "unreachable" } | { status: "signed-out" } | { status: "signed-in"; session: Session };

const SIGN_IN_FAILED = "Signing in didn't work. Check the connection and try again.";

/**
 * Who's signed in (spec 0003). Shows the sign-in screen when nobody is, the "Starting up" and
 * "Can't reach the server" screens, and a sign-in over the page when a sign-in ends mid-work.
 */
export function SessionProvider({ api, signInButton, waking = false, children }: SessionProviderProps) {
  const [state, setState] = useState<State>({ status: "checking" });
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [reauth, setReauth] = useState(false);
  const waiting = useRef<Array<() => void>>([]);

  const check = useCallback(async () => {
    setState({ status: "checking" });
    try {
      setState({ status: "signed-in", session: await api.getSession() });
    } catch (e) {
      setState(e instanceof ApiSignInRequired ? { status: "signed-out" } : { status: "unreachable" });
    }
  }, [api]);

  useEffect(() => {
    void check();
  }, [check]);

  const signIn = useCallback(
    async (credential: string) => {
      setBusy(true);
      setProblem(undefined);
      try {
        const session = await api.signInWithGoogle(credential);
        setState({ status: "signed-in", session });
        setReauth(false);
        waiting.current.splice(0).forEach((resume) => resume());
      } catch (e) {
        setProblem(e instanceof ApiNoAccessError ? e.message : e instanceof ApiUnavailableError ? SIGN_IN_FAILED : e instanceof Error ? e.message : SIGN_IN_FAILED);
      } finally {
        setBusy(false);
      }
    },
    [api],
  );

  const value = useMemo<SessionValue | null>(() => {
    if (state.status !== "signed-in") return null;
    return {
      session: state.session,
      can: canFrom(state.session),
      signOut: async () => {
        try {
          await api.signOut();
        } finally {
          setProblem(undefined);
          setState({ status: "signed-out" });
        }
      },
      reauthenticate: () =>
        new Promise<void>((resolve) => {
          waiting.current.push(resolve);
          setProblem(undefined);
          setReauth(true);
        }),
    };
  }, [api, state]);

  if (state.status === "checking") {
    return (
      <main className={styles.screen} role="status">
        <p className={styles.headline}>{waking ? "Starting up, this takes about a minute…" : "Loading…"}</p>
      </main>
    );
  }
  if (state.status === "unreachable") {
    return (
      <main className={styles.screen} role="alert">
        <p className={styles.headline}>Can't reach the server. Check your connection and try again.</p>
        <Button variant="primary" onClick={() => void check()}>
          Try again
        </Button>
      </main>
    );
  }
  if (state.status === "signed-out" || !value) {
    return <SignInPage button={signInButton((c) => void signIn(c))} problem={problem} busy={busy} />;
  }
  return (
    <SessionContext.Provider value={value}>
      {children}
      {reauth && <SignInPage variant="dialog" button={signInButton((c) => void signIn(c))} problem={problem} busy={busy} />}
      {waking && (
        <p className={styles.waking} role="status">
          Starting up, this takes about a minute…
        </p>
      )}
    </SessionContext.Provider>
  );
}
