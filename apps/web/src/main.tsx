import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MockApiClient, type MockApiClientOptions } from "@bc/api-client";
import { AppShell, Dashboard } from "@bc/ui";
import "@bc/ui/tokens.css";

/**
 * Website entry. Uses the mock API until the backend exists (plan 0001).
 * For reviewing states during development: ?scenario=empty|unreachable and ?desktop=1
 * (desktop=1 previews the desktop app's extra controls; the real desktop app sets this itself).
 */
const params = new URLSearchParams(window.location.search);
const scenario = (params.get("scenario") ?? "default") as NonNullable<MockApiClientOptions["scenario"]>;
const previewDesktop = params.get("desktop") === "1";
const api = new MockApiClient({ scenario, delayMs: 400 });

const notYet = (what: string) => () => window.alert(`${what} isn't built yet.`);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppShell automations={[{ id: "gazette-name-change", label: "Gazette: change of name", current: true }]}>
      <Dashboard
        api={api}
        capabilities={{ desktop: previewDesktop }}
        {...(previewDesktop ? { desktop: { session: { loggedIn: true }, run: { done: 7, total: 12 } } } : {})}
        onAction={(kind) => notYet(`"${kind}"`)()}
        onNewApplicant={notYet("Adding an applicant")}
        onSubmitToPortal={notYet("Submitting to the portal")}
      />
    </AppShell>
  </StrictMode>,
);
