import { useEffect, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import { roleLabel, type NextActionKind } from "@bc/core";
import { useSession } from "../access/SessionContext";
import { AppShell } from "../components/AppShell";
import { Dashboard } from "../features/gazette-name-change/dashboard/Dashboard";
import type { DesktopState } from "../features/gazette-name-change/dashboard/PortalSessionStrip";
import { ApplicantPage } from "../features/gazette-name-change/applicant/ApplicantPage";
import type { LocationSource } from "../features/gazette-name-change/applicant/LocationPicker";
import { DocumentsPage } from "../features/gazette-name-change/documents/DocumentsPage";
import { LinkedHereContext, type DesktopDocuments } from "../features/gazette-name-change/documents/adapter";
import { PeoplePage } from "../people/PeoplePage";

/**
 * The signed-in app, shared by the website and the desktop app (specs 0001–0004). Hash routes:
 * #/ dashboard, #/applicants/new, #/applicants/<id>, #/applicants/<id>/documents (desktop), #/people (Owner).
 */
export interface AppPagesProps {
  api: ApiClient;
  /** Desktop app: local folders. Absent on the website. */
  documents?: DesktopDocuments;
  /** Website preview of the desktop-only controls (sample mode). */
  previewDesktop?: boolean;
  desktopState?: DesktopState;
  locations: LocationSource;
  loadTemplate: () => Promise<Uint8Array>;
}

type Route = { page: "dashboard" } | { page: "applicant"; id?: string } | { page: "documents"; id: string } | { page: "people" };

export function readRoute(hash: string): Route {
  if (hash === "#/people") return { page: "people" };
  const documents = /^#\/applicants\/([^/]+)\/documents$/.exec(hash);
  if (documents) return { page: "documents", id: decodeURIComponent(documents[1]!) };
  const match = /^#\/applicants\/([^/]+)$/.exec(hash);
  if (!match) return { page: "dashboard" };
  return match[1] === "new" ? { page: "applicant" } : { page: "applicant", id: decodeURIComponent(match[1]!) };
}

const go = (hash: string) => {
  window.location.hash = hash;
};

const DOCUMENT_ACTIONS: NextActionKind[] = ["link_folder", "check_documents", "relink_folder", "replace_scan"];

export function AppPages({ api, documents, previewDesktop = false, desktopState, locations, loadTemplate }: AppPagesProps) {
  const { session, can, signOut } = useSession()!;
  const [route, setRoute] = useState<Route>(() => readRoute(window.location.hash));
  const [returnedFrom, setReturnedFrom] = useState<{ applicantId: string; message: string } | undefined>();
  const [linkedHere, setLinkedHere] = useState<ReadonlySet<string> | undefined>();
  const desktop = Boolean(documents) || previewDesktop;

  useEffect(() => {
    const onHash = () => setRoute(readRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (!documents) return;
    const load = () => void documents.linkedHere().then((ids) => setLinkedHere(new Set(ids)));
    load();
    return documents.onChange(load);
  }, [documents]);

  const managesPeople = can("users.manage");
  const page: Route = (route.page === "people" && !managesPeople) || (route.page === "documents" && !documents) ? { page: "dashboard" } : route;

  const onAction = (kind: NextActionKind, applicant: { id: string }) => {
    const id = encodeURIComponent(applicant.id);
    if (kind === "edit_details" || kind === "generate_form") go(`#/applicants/${id}`);
    else if (documents && DOCUMENT_ACTIONS.includes(kind)) {
      if (kind === "link_folder" || kind === "relink_folder") void documents.link(applicant.id).then(() => go(`#/applicants/${id}/documents`));
      else go(`#/applicants/${id}/documents`);
    } else window.alert(`"${kind}" isn't built yet.`);
  };

  return (
    <LinkedHereContext.Provider value={linkedHere}>
      <AppShell
        automations={[{ id: "gazette-name-change", label: "Gazette: change of name", current: page.page !== "people", onSelect: () => go("#/") }]}
        pages={managesPeople ? [{ id: "people", label: "People", current: page.page === "people", onSelect: () => go("#/people") }] : []}
        account={{ name: session.person.name ?? session.person.email, role: roleLabel(session.person.role), onSignOut: () => void signOut().then(() => go("#/")) }}
      >
        {page.page === "people" ? (
          <PeoplePage api={api} />
        ) : page.page === "documents" ? (
          <DocumentsPage key={page.id} api={api} applicantId={page.id} documents={documents!} onBack={() => go("#/")} />
        ) : page.page === "dashboard" ? (
          <Dashboard
            key={returnedFrom?.applicantId ?? "dashboard"}
            api={api}
            capabilities={{ desktop }}
            {...(desktopState ? { desktop: desktopState } : {})}
            {...(returnedFrom ? { returnedFrom } : {})}
            onAction={onAction}
            onNewApplicant={() => {
              setReturnedFrom(undefined);
              go("#/applicants/new");
            }}
            onSubmitToPortal={() => window.alert("Submitting to the portal comes next (spec 0005).")}
          />
        ) : (
          <ApplicantPage
            key={page.id ?? "new"}
            api={api}
            {...(page.id ? { applicantId: page.id } : {})}
            locations={locations}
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
    </LinkedHereContext.Provider>
  );
}
