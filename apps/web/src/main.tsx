import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HttpApiClient, MockApiClient, SAMPLE_OWNER_EMAIL, type ApiClient, type MockApiClientOptions } from "@bc/api-client";
import { AppPages, Button, samplePortal, SessionProvider } from "@bc/ui";
import templateUrl from "@bc/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf?url";
import "@bc/ui/tokens.css";
import { DesktopSignIn } from "./DesktopSignIn";
import { GoogleButton } from "./GoogleButton";
import { webLocations } from "./locations";
import { setWaking, useWaking } from "./waking";

/**
 * Website entry (spec 0003). Talks to the backend on the same address, signed in with a cookie.
 * `npm run dev:sample` (Vite mode "sample") uses the built-in sample data instead, with a fake sign-in.
 * Pages (shared with the desktop app, in @bc/ui AppPages): #/ dashboard, #/applicants/new,
 * #/applicants/<id>, #/people (Owner); plus #/desktop-sign-in, the hand-off to the desktop app.
 * For reviewing states in sample mode: ?scenario=empty|unreachable and ?desktop=1
 * (desktop=1 previews the desktop app's extra controls; the real desktop app sets this itself).
 */
const params = new URLSearchParams(window.location.search);
const sampleMode = import.meta.env.MODE === "sample";
const previewDesktop = params.get("desktop") === "1";
/** ?desktop=1 shows the desktop-only controls with a stand-in portal window (for review). */
const previewPortal = samplePortal("ready");
const api: ApiClient = sampleMode
  ? new MockApiClient({ scenario: (params.get("scenario") ?? "default") as NonNullable<MockApiClientOptions["scenario"]>, delayMs: 300 })
  : new HttpApiClient({ onWaking: setWaking });

const loadTemplate = async () => new Uint8Array(await (await fetch(templateUrl)).arrayBuffer());

/** The sign-in button: Google's, or a stand-in in sample mode. */
function SignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const [clientId, setClientId] = useState<string>();
  useEffect(() => {
    if (sampleMode) return;
    api.getPublicConfig().then(
      (c) => setClientId(c.googleClientId),
      () => setClientId(undefined),
    );
  }, []);
  if (sampleMode) {
    return (
      <Button variant="primary" onClick={() => onCredential(`${SAMPLE_OWNER_EMAIL}|Ilyas Kukshiwala`)}>
        Sign in (sample data, as the Owner)
      </Button>
    );
  }
  return <GoogleButton clientId={clientId} onCredential={onCredential} />;
}

/** #/desktop-sign-in is the website's own page (spec 0004); everything else is the shared app. */
function Pages() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (hash.startsWith("#/desktop-sign-in?")) return <DesktopSignIn api={api} query={hash.slice("#/desktop-sign-in?".length)} />;
  return (
    <AppPages
      api={api}
      previewDesktop={previewDesktop}
      {...(previewDesktop ? { portal: previewPortal } : {})}
      locations={webLocations}
      loadTemplate={loadTemplate}
    />
  );
}

function App() {
  const waking = useWaking();
  return (
    <SessionProvider api={api} waking={waking} signInButton={(onCredential) => <SignInButton onCredential={onCredential} />}>
      <Pages />
    </SessionProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
