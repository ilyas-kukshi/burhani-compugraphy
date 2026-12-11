import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MockApiClient, type MockApiClientOptions } from "@bc/api-client";
import { AppShell, ApplicantPage, Dashboard } from "@bc/ui";
import templateUrl from "@bc/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf?url";
import "@bc/ui/tokens.css";
import { webLocations } from "./locations";

/**
 * Website entry. Uses the mock API until the backend exists (spec 0003).
 * Pages: #/ dashboard, #/applicants/new, #/applicants/<id>.
 * For reviewing states during development: ?scenario=empty|unreachable and ?desktop=1
 * (desktop=1 previews the desktop app's extra controls; the real desktop app sets this itself).
 */
const params = new URLSearchParams(window.location.search);
const scenario = (params.get("scenario") ?? "default") as NonNullable<MockApiClientOptions["scenario"]>;
const previewDesktop = params.get("desktop") === "1";
const api = new MockApiClient({ scenario, delayMs: 300 });

const loadTemplate = async () => new Uint8Array(await (await fetch(templateUrl)).arrayBuffer());
const notYet = (what: string) => () => window.alert(`${what} isn't built yet.`);

type Route = { page: "dashboard" } | { page: "applicant"; id?: string };

function readRoute(): Route {
  const match = /^#\/applicants\/(.+)$/.exec(window.location.hash);
  if (!match) return { page: "dashboard" };
  return match[1] === "new" ? { page: "applicant" } : { page: "applicant", id: decodeURIComponent(match[1]!) };
}

const go = (hash: string) => {
  window.location.hash = hash;
};

function App() {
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

  return (
    <AppShell automations={[{ id: "gazette-name-change", label: "Gazette: change of name", current: true, onSelect: () => go("#/") }]}>
      {route.page === "dashboard" ? (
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
          key={route.id ?? "new"}
          api={api}
          {...(route.id ? { applicantId: route.id } : {})}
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
