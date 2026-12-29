import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import { DGPS_STATUS_URL, fullName, roleLabel, type NextActionKind } from "@bc/core";
import { useSession } from "../access/SessionContext";
import { AppShell } from "../components/AppShell";
import { Dashboard } from "../features/gazette-name-change/dashboard/Dashboard";
import type { DashboardView } from "../features/gazette-name-change/dashboard/view";
import type { Applicant, ApplicantSummary, LinkedFolder, Location } from "@bc/contracts";
import type { DesktopPortal } from "../features/gazette-name-change/portal/adapter";
import { CheckPortalDialog } from "../features/gazette-name-change/portal/CheckPortalDialog";
import { JournalDialog } from "../features/gazette-name-change/portal/JournalDialog";
import { SettingsPage } from "../settings/SettingsPage";
import type { DesktopUpdates } from "./updates/adapter";
import { UpdateNotice } from "./updates/UpdateNotice";
import { useUpdates } from "./updates/useUpdates";
import { ApplicantPage } from "../features/gazette-name-change/applicant/ApplicantPage";
import type { LocationSource } from "../features/gazette-name-change/applicant/LocationPicker";
import { DocumentsPage } from "../features/gazette-name-change/documents/DocumentsPage";
import { LinkedFoldersContext, type DesktopDocuments } from "../features/gazette-name-change/documents/adapter";
import { PeoplePage } from "../people/PeoplePage";

/**
 * The signed-in app, shared by the website and the desktop app (specs 0001–0004). Hash routes:
 * #/ dashboard, #/applicants/new, #/applicants/<id>, #/applicants/<id>/documents (desktop), #/people (Owner),
 * #/settings.
 */
export interface AppPagesProps {
  api: ApiClient;
  /** Desktop app: local folders. Absent on the website. */
  documents?: DesktopDocuments;
  /** Website preview of the desktop-only controls (sample mode). */
  previewDesktop?: boolean;
  /** Desktop app (or its preview): Aaple Sarkar and submitting (spec 0005). */
  portal?: DesktopPortal;
  /** Desktop app: updating itself (spec 0007). */
  updates?: DesktopUpdates;
  locations: LocationSource;
  loadTemplate: () => Promise<Uint8Array>;
}

type Route = { page: "dashboard" } | { page: "applicant"; id?: string } | { page: "documents"; id: string } | { page: "people" } | { page: "settings" };

export function readRoute(hash: string): Route {
  if (hash === "#/people") return { page: "people" };
  if (hash === "#/settings") return { page: "settings" };
  const documents = /^#\/applicants\/([^/]+)\/documents$/.exec(hash);
  if (documents) return { page: "documents", id: decodeURIComponent(documents[1]!) };
  const match = /^#\/applicants\/([^/]+)$/.exec(hash);
  if (!match) return { page: "dashboard" };
  return match[1] === "new" ? { page: "applicant" } : { page: "applicant", id: decodeURIComponent(match[1]!) };
}

const go = (hash: string) => {
  window.location.hash = hash;
};

const DOCUMENT_ACTIONS: NextActionKind[] = ["link_folder", "check_documents", "view_documents", "relink_folder", "replace_scan"];

type Open = { kind: "check_portal" | "journal"; applicant: ApplicantSummary } | undefined;

export function AppPages({ api, documents, previewDesktop = false, portal, updates, locations, loadTemplate }: AppPagesProps) {
  const updatesView = useUpdates(updates);
  const { session, can, signOut } = useSession()!;
  const [route, setRoute] = useState<Route>(() => readRoute(window.location.hash));
  const [returnedFrom, setReturnedFrom] = useState<{ applicantId: string; message: string; isNew: boolean } | undefined>();
  // Spec 0022: where the operator was in the list, until the app is closed or they sign out.
  const listView = useRef<DashboardView | undefined>(undefined);
  const [linkedFolders, setLinkedFolders] = useState<ReadonlyMap<string, LinkedFolder> | undefined>();
  const [open, setOpen] = useState<Open>();
  const [reloadKey, setReloadKey] = useState(0);
  const desktop = Boolean(documents) || previewDesktop;

  useEffect(() => {
    const onHash = () => setRoute(readRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    // The message from the last save has been read once another page is opened.
    if (route.page !== "dashboard") setReturnedFrom(undefined);
  }, [route]);
  useEffect(() => {
    if (!documents) return;
    const load = () => void documents.linkedFolders().then((list) => setLinkedFolders(new Map(list.map((f) => [f.applicantId, f]))));
    load();
    return documents.onChange(load);
  }, [documents]);

  const managesPeople = can("users.manage");
  const page: Route = (route.page === "people" && !managesPeople) || (route.page === "documents" && !documents) ? { page: "dashboard" } : route;
  const onDashboard = page.page !== "people" && page.page !== "settings";

  const onAction = (kind: NextActionKind, applicant: { id: string }) => {
    const id = encodeURIComponent(applicant.id);
    if (kind === "edit_details" || kind === "generate_form") go(`#/applicants/${id}`);
    else if (documents && DOCUMENT_ACTIONS.includes(kind)) {
      if (kind === "link_folder" || kind === "relink_folder") void documents.link(applicant.id).then(() => go(`#/applicants/${id}/documents`));
      else go(`#/applicants/${id}/documents`);
    } else if (kind === "choose_village") go(`#/applicants/${id}`);
    else if (portal && kind === "retry_automation") void retry(applicant as ApplicantSummary);
    else if (portal && kind === "check_portal") setOpen({ kind: "check_portal", applicant: applicant as ApplicantSummary });
    else if (portal && kind === "pay")
      void portal.pay([id]).catch((e: unknown) => window.alert(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't start the payment."));
    else if (portal && kind === "view_receipt") void portal.openReceipt(id).then((problem) => problem && window.alert(problem));
    else if (kind === "view_on_dgps") viewOnDgps(applicant as ApplicantSummary);
    else window.alert(`"${kind}" isn't built yet.`);
  };

  /**
   * Spec 0012: DGPS's status page. The desktop app opens it searched; a website can't fill in another
   * site's page, so it opens DGPS and copies the application ID.
   */
  const viewOnDgps = (applicant: ApplicantSummary) => {
    if (!applicant.applicationId) return;
    if (portal) return void portal.viewOnDgps(applicant.applicationId);
    window.open(DGPS_STATUS_URL, "_blank", "noopener");
    void navigator.clipboard?.writeText(applicant.applicationId).then(
      () => window.alert("Application ID copied. On DGPS's page choose Change In Name, paste it and press Search."),
      () => window.alert(`On DGPS's page choose Change In Name, enter ${applicant.applicationId} and press Search.`),
    );
  };

  /** Retry keeps the applicant in its batch; it continues by its ID if one was saved. */
  const retry = async (applicant: ApplicantSummary) => {
    if (!portal) return;
    if ((await portal.status()) !== "ready") return void portal.login();
    const batchId = applicant.batchId ?? (await api.createBatch([applicant.id])).id;
    await portal.submit(batchId, [applicant.id]);
  };

  /** Submit to portal, confirmed: save chosen locations, name the batch, start the run (spec 0005). */
  const submitToPortal = async (applicants: Applicant[], chosen: Record<string, Location>) => {
    if (!portal) throw new Error("Submitting needs the desktop app.");
    for (const a of applicants) {
      const location = chosen[a.id];
      if (location) await api.updateApplicant(a.id, { ...a.details, location }, a.version);
    }
    const batch = await api.createBatch(applicants.map((a) => a.id));
    await portal.submit(batch.id, applicants.map((a) => a.id));
  };

  return (
    <LinkedFoldersContext.Provider value={linkedFolders}>
      <AppShell
        automations={[{ id: "gazette-name-change", label: "Gazette: change of name", current: onDashboard, onSelect: () => go("#/") }]}
        pages={[
          ...(managesPeople ? [{ id: "people", label: "People", current: page.page === "people", onSelect: () => go("#/people") }] : []),
          { id: "settings", label: "Settings", current: page.page === "settings", onSelect: () => go("#/settings") },
        ]}
        account={{ name: session.person.name ?? session.person.email, role: roleLabel(session.person.role), onSignOut: () => void signOut().then(() => go("#/")) }}
        notice={updatesView ? <UpdateNotice view={updatesView} /> : undefined}
      >
        {page.page === "people" ? (
          <PeoplePage api={api} />
        ) : page.page === "settings" ? (
          <SettingsPage
            api={api}
            {...(updatesView ? { updates: updatesView } : {})}
            {...(portal
              ? {
                  refreshLists: async (onProgress: (done: number, total: number) => void) => {
                    const stop = portal.onRefreshProgress(onProgress);
                    try {
                      await portal.refreshLists();
                    } finally {
                      stop();
                    }
                  },
                }
              : {})}
          />
        ) : page.page === "documents" ? (
          <DocumentsPage key={page.id} api={api} applicantId={page.id} documents={documents!} onBack={() => go("#/")} />
        ) : page.page === "dashboard" ? (
          <Dashboard
            key={`${returnedFrom?.applicantId ?? "dashboard"}:${reloadKey}`}
            api={api}
            capabilities={{ desktop }}
            {...(portal ? { portal } : {})}
            locations={locations}
            onSecondary={(kind, applicant) => {
              if (!portal) return;
              if (kind === "what_happened") setOpen({ kind: "journal", applicant });
              else void portal.openSaved(applicant.id);
            }}
            {...(returnedFrom ? { returnedFrom } : {})}
            initialView={listView.current}
            onViewChange={(view) => {
              listView.current = view;
            }}
            {...(documents ? { onApplicantChanged: documents.onChange, onLinkFolder: documents.link } : {})}
            onAction={onAction}
            onNewApplicant={() => {
              setReturnedFrom(undefined);
              go("#/applicants/new");
            }}
            onSubmitToPortal={submitToPortal}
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
              setReturnedFrom({ applicantId: applicant.id, message, isNew: !page.id });
              go("#/");
            }}
            onViewOnDgps={(a) => viewOnDgps(a)}
            {...(portal ? { onReceipt: portal.openReceipt } : {})}
          />
        )}
      </AppShell>
      {open?.kind === "journal" && portal && (
        <JournalDialog name={fullName(open.applicant.newName)} load={() => portal.journal(open.applicant.id)} onClose={() => setOpen(undefined)} />
      )}
      {open?.kind === "check_portal" && portal && (
        <CheckPortalDialog
          name={fullName(open.applicant.newName)}
          onOpenHistory={() => void portal.openHistory()}
          onClose={() => {
            setOpen(undefined);
            setReloadKey((k) => k + 1);
          }}
          onFound={async (applicationId) => {
            const full = await api.getApplicant(open.applicant.id);
            const districtId = full.details.location.district?.id;
            if (!districtId) throw new Error("Choose the district first (Edit details), then enter the ID.");
            await api.reportSubmission(full.id, { type: "created", applicationId, districtId, byHand: true });
            await retry({ ...open.applicant, stage: "ready_to_submit" });
          }}
          onNotCreated={async () => {
            await api.reportSubmission(open.applicant.id, { type: "not_created" });
            await retry({ ...open.applicant, stage: "ready_to_submit" });
          }}
        />
      )}
    </LinkedFoldersContext.Provider>
  );
}
