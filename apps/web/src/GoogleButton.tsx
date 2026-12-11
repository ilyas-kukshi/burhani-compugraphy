import { useEffect, useRef, useState } from "react";

/** The parts of Google Identity Services this page uses. */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode?: "popup"; auto_select?: boolean }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";
let loading: Promise<GoogleIdentity> | undefined;

function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google) return Promise.resolve(window.google);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google) : reject(new Error("Google sign-in didn't load.")));
    script.onerror = () => {
      loading = undefined;
      reject(new Error("Google sign-in didn't load."));
    };
    document.head.append(script);
  });
  return loading;
}

/** Google's own "Sign in with Google" button (spec 0003). The client ID comes from the backend. */
export function GoogleButton({ clientId, onCredential }: { clientId: string | undefined; onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [problem, setProblem] = useState<string | undefined>();

  useEffect(() => {
    if (!clientId) return;
    let live = true;
    loadGoogle().then(
      (google) => {
        if (!live || !ref.current) return;
        google.accounts.id.initialize({ client_id: clientId, callback: (r) => callback.current(r.credential), ux_mode: "popup" });
        google.accounts.id.renderButton(ref.current, { type: "standard", theme: "outline", size: "large", text: "signin_with", shape: "rectangular", width: 280 });
      },
      () => live && setProblem("Google sign-in didn't load. Check the connection and reload the page."),
    );
    return () => {
      live = false;
    };
  }, [clientId]);

  if (problem) return <p role="alert">{problem}</p>;
  return <div ref={ref} style={{ minHeight: 44 }} />;
}
