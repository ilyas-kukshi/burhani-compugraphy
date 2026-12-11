import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HttpApiClient, MockApiClient, SAMPLE_OWNER_EMAIL, type ApiClient, type MockApiClientOptions } from "@bc/api-client";
import { roleLabel } from "@bc/core";
import { AppShell, ApplicantPage, Button, Dashboard, PeoplePage, SessionProvider, useSession } from "@bc/ui";
import templateUrl from "@bc/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf?url";
import "@bc/ui/tokens.css";
import { DesktopSignIn } from "./DesktopSignIn";
import { GoogleButton } from "./GoogleButton";
import { webLocations } from "./locations";
import { setWaking, useWaking } from "./waking";

/**
 * Website entry (spec 0003). Talks to the backend on the same address, signed in with a cookie.
 * `npm run dev:sample` (Vite mode "sample") uses the built-in sample data instead, with a fake sign-in.
 * Pages: #/ dashboard, #/applicants/new, #/applicants/<id>, #/people (Owner).
 * For reviewing states in sample mode: ?scenario=empty|unreachable and ?desktop=1
 * (desktop=1 previews the desktop app's extra controls; the real desktop app sets this itself).
 */
const params = new URLSearchParams(window.location.search);
const sampleMode = import.meta.env.MODE === "sample";
const previewDesktop = params.get("desktop") === "1";
const api: ApiClient = sampleMode
  ? new MockApiClient({ scenario: (params.get("scenario") ?? "default") as NonNullable<MockApiClientOptions["scenario"]>, delayMs: 300 })
  : new HttpApiClient({ onWaking: setWaking });

const loadTemplate = async () => new Uint8Array(await (await fetch(templateUrl)).arrayBuffer());
const notYet = (what: string) => () => window.alert(`${what} isn't built yet.`);

type Route = { page: "dashboard" } | { page: "applicant"; id?: string } | { page: "people" } | { page: "desktop-sign-in"; query: string };

function readRoute(): Route {
  if (window.location.hash === "#/people") return { page: "people" };
  if (window.location.hash.startsWith("#/desktop-sign-in?")) return { page: "desktop-sign-in", query: window.location.hash.slice("#/desktop-sign-in?".length) };
  const match = /^#\/applicants\/(.+)$/.exec(window.location.hash);
  if (!match) return { page: "dashboard" };
  return match[1] === "new" ? { page: "applicant" } : { page: "applicant", id: decodeURIComponent(match[1]!) };
}

const go = (hash: string) => {
  window.location.hash = hash;
};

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

function Pages() {
  const { session, can, signOut } = useSession()!;
  const [route, setRoute] = useState<Route>(readRoute);
  const [returnedFrom, setReturnedFrom] = useState<{ applicantId: string; message: string } | undefined>();

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const managesPeople = can("users.manage");
  if (route.page === "desktop-sign-in") return <DesktopSignIn api={api} query={route.query} />;
  const page = route.page === "people" && !managesPeople ? { page: "dashboard" as const } : route;

  return (
    <AppShell
      automations={[{ id: "gazette-name-change", label: "Gazette: change of name", current: page.page !== "people", onSelect: () => go("#/") }]}
      pages={managesPeople ? [{ id: "people", label: "People", current: page.page === "people", onSelect: () => go("#/people") }] : []}
      account={{ name: session.person.name ?? session.person.email, role: roleLabel(session.person.role), onSignOut: () => void signOut().then(() => go("#/")) }}
    >
      {page.page === "people" ? (
        <PeoplePage api={api} />
      ) : page.page === "dashboard" ? (
        <Dashboard
          key={returnedFrom?.applicantId ?? "dashboard"}
          api={api}
          capabilities={{ desktop: previewDesktop }}
          {...(previewDesktop ? { desktop: { session: { loggedIn: true } } } : {})}
          {...(returnedFrom ? { returnedFrom } : {})}
          onAction={(kind, applicant) => {
            if (kind === "edit_details" || kind === "generate_form") go(`#/applicants/${encodeURIComponent(applicant.id)}`);
            else notYet(`"${kind}"`)();
          }}
          onNewApplicant={() => {
            setReturnedFrom(undefined);
            go("#/applicants/new");
          }}
          onSubmitToPortal={notYet("Submitting to the portal")}
        />
      ) : (
        <ApplicantPage
          key={page.id ?? "new"}
          api={api}
          {...(page.id ? { applicantId: page.id } : {})}
          locations={webLocations}
          loadTemplate={loadTemplate}
          onCancel={() => {
            setReturnedFrom(undefined);
            go("#/");
          }}
          onDone={(applicant, message) => {
            setReturnedFrom({ applicantId: applicant.id, message });
            go("#/");
          }}
        />
      )}
    </AppShell>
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
