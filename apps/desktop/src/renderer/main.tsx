import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { HttpApiClient } from "@bc/api-client";
import { AppPages, Button, SessionProvider, type DesktopDocuments } from "@bc/ui";
import templateUrl from "@bc/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf?url";
import "@bc/ui/tokens.css";
import type { DesktopBridge } from "../bridge";
import { withLiveLists } from "./locations";
import { makeApprovalPages } from "./approvals";
import { makeGazettePages } from "./gazette";

/**
 * The desktop app's screens (spec 0004): the website's pages with the desktop parts switched on,
 * talking to the same backend with a token kept in the computer's secure store.
 */
declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}

const bridge = window.desktop;
const saved = await bridge.token();
const api = new HttpApiClient({ baseUrl: bridge.backendUrl, auth: "token", ...(saved ? { token: saved } : {}), onToken: (t) => void bridge.saveToken(t) });
const documents: DesktopDocuments = bridge.documents;
// Gazette pages (spec 0013) are drawn here in the window, where Chromium can draw.
const portal = {
  ...bridge.portal,
  gazettePages: (requests: Parameters<typeof makeGazettePages>[1], onProgress: (m: string) => void) => makeGazettePages(bridge.portal, requests, onProgress),
  approvalPages: (requests: Parameters<typeof makeApprovalPages>[1], onProgress: (m: string) => void) => makeApprovalPages(bridge.portal, requests, onProgress),
};
const updates = bridge.updates;
const locations = withLiveLists(() => bridge.portal.liveLists());
const loadTemplate = async () => new Uint8Array(await (await fetch(templateUrl)).arrayBuffer());

function SignInButton() {
  const [state, setState] = useState<"idle" | "waiting" | "failed">("idle");
  return (
    <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
      <Button
        variant="primary"
        disabled={state === "waiting"}
        onClick={() => {
          setState("waiting");
          bridge.signIn().then(
            (token) => {
              api.useToken(token);
              window.location.reload();
            },
            () => setState("failed"),
          );
        }}
      >
        Sign in with Google
      </Button>
      <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--ink-3)" }} role={state === "failed" ? "alert" : undefined}>
        {state === "waiting"
          ? "Finish signing in in your browser, then come back here."
          : state === "failed"
            ? "Signing in didn't finish. Try again."
            : "Opens your browser to sign in with Google."}
      </p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider api={api} signInButton={() => <SignInButton />}>
      <AppPages api={api} documents={documents} portal={portal} updates={updates} locations={locations} loadTemplate={loadTemplate} />
    </SessionProvider>
  </StrictMode>,
);
