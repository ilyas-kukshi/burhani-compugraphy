import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiSignInRequired, type ApiClient } from "@bc/api-client";
import type { Applicant, ApplicantSummary, Batch, DgpsCheckRun, Location, Source } from "@bc/contracts";
import {
  countByStage,
  formatApplicationId,
  formatSerial,
  fullName,
  STAGE_LABELS,
  TAB_LABELS,
  tabOf,
  approvalDay,
  filterApplicants,
  inBatch,
  openingStage,
  pruneSelection,
  selectAllShown,
  toggleSelected,
  type BatchScope,
  type ListTab,
  type NextActionKind,
} from "@bc/core";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import { useCan, useSession } from "../../../access/SessionContext";
import { ApplicantList } from "./ApplicantList";
import { approvalSummary, dgpsRunResult, lastCheckLine } from "./dgpsText";
import type { ApprovalPagesResult, GazettePagesResult } from "../portal/adapter";

/** Spec 0013: "Made pages for 9 applicants: 9 files and 1 combined file." */
export function gazetteSummary(r: GazettePagesResult): string {
  if (!r.made) return "No pages were made.";
  const people = `${r.made} applicant${r.made === 1 ? "" : "s"}`;
  return `Made pages for ${people}: ${r.files - 1} file${r.files - 1 === 1 ? "" : "s"} and 1 combined file.`;
}
import { ArchiveDialog } from "./ArchiveDialog";
import { ArchivedList } from "./ArchivedList";
import { BatchSelector } from "./BatchSelector";
import { FileAgainDialog } from "./FileAgainDialog";
import { MovedBackNotice } from "./MovedBackNotice";
import { SubmitDialog } from "./SubmitDialog";
import type { LocationSource } from "../applicant/LocationPicker";
import { useLinkedFolders } from "../documents/adapter";
import type { DesktopPortal } from "../portal/adapter";
import { PortalStrip } from "../portal/PortalStrip";
import { usePortal } from "../portal/usePortal";
import { StageTabs } from "./StageTabs";
import { ISSUES_STEP } from "./GazetteIssues";
import type { DashboardView, IssuesView } from "./view";
import { Connecting, NoApplicants, Unreachable } from "./states";
import styles from "./Dashboard.module.css";

export interface Capabilities {
  /** True in the desktop app: local folders, portal automation and payment are available. */
  desktop: boolean;
}

export interface DashboardProps {
  api: ApiClient;
  capabilities: Capabilities;
  /** Desktop only: Aaple Sarkar and submitting (spec 0005). */
  portal?: DesktopPortal;
  /** District / taluka / village lists, for applicants missing them when submitting. */
  locations?: LocationSource;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  /** Secondary actions on a row (desktop): what happened on the portal, open a submitted one there. */
  onSecondary?: (kind: SecondaryAction, applicant: ApplicantSummary) => void;
  onNewApplicant: () => void;
  /**
   * Called when the operator confirms Submit: saves any locations chosen in the dialog, creates the
   * batch and starts the run. Rejects with a message to show in the dialog.
   */
  onSubmitToPortal: (applicants: Applicant[], chosen: Record<string, Location>) => Promise<void>;
  /** Just saved on the applicant page: show the message. A new applicant's tab is opened, without filters. */
  returnedFrom?: { applicantId: string; message: string; isNew?: boolean };
  /** Spec 0022: where the operator was in the list; absent on first opening. */
  initialView?: DashboardView | undefined;
  onViewChange?: (view: DashboardView) => void;
  /** Desktop: the app changed an applicant in the background (documents, a payment found); reload the list. */
  onApplicantChanged?: (listener: (applicantId: string) => void) => () => void;
  /** Desktop: choose the folder for an applicant, without leaving the Submit window (spec 0021). */
  onLinkFolder?: (applicantId: string) => Promise<unknown>;
}

export type SecondaryAction = "what_happened" | "open_on_portal";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; applicants: ApplicantSummary[]; batches: Batch[] };

const LIST_ID = "gazette-applicants";

export function Dashboard({ api, capabilities, portal, locations, onAction, onSecondary, onNewApplicant, onSubmitToPortal, returnedFrom, initialView, onViewChange, onApplicantChanged, onLinkFolder }: DashboardProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [remembered] = useState(() => (returnedFrom?.isNew ? undefined : initialView));
  const [scope, setScope] = useState<BatchScope>(remembered?.batch ?? "all");
  const [stage, setStage] = useState<ListTab>(remembered?.stage ?? "needs_fix");
  const [source, setSource] = useState<Source | undefined>(remembered?.source);
  const [query, setQuery] = useState(remembered?.query ?? "");
  const [allStages, setAllStages] = useState(remembered?.allStages ?? false);
  const [movedTo, setMovedTo] = useState<ListTab | undefined>();
  const [issues, setIssues] = useState<IssuesView>(remembered?.issues ?? { toggled: new Map(), shown: ISSUES_STEP });
  const scrollY = useRef(remembered?.scrollY ?? 0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [paymentsNote, setPaymentsNote] = useState<string | undefined>();
  // Spec 0010: Change a submitted application.
  const [changing, setChanging] = useState<ApplicantSummary | undefined>();
  const [changeProblem, setChangeProblem] = useState<string | undefined>();
  const [changeNote, setChangeNote] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  // Spec 0011: archive, and the Owners' archived list.
  const [archiving, setArchiving] = useState<ApplicantSummary | undefined>();
  // Spec 0025: a new application after a DGPS rejection.
  const [filingAgain, setFilingAgain] = useState<ApplicantSummary | undefined>();
  const folders = useLinkedFolders();
  // Spec 0013: gazette pages (or approval pages, spec 0027) in progress, or their result.
  const [gazette, setGazette] = useState<{ progress?: string; result?: GazettePagesResult; summary?: string; after?: string; error?: string } | undefined>();
  // Spec 0023: ticked applicants to mark as made, once confirmed.
  const [marking, setMarking] = useState<ApplicantSummary[] | undefined>();
  const [markProblem, setMarkProblem] = useState<string | undefined>();
  // Spec 0012: DGPS's decision.
  const [dgpsNote, setDgpsNote] = useState<string | undefined>();
  const [lastDgps, setLastDgps] = useState<DgpsCheckRun | null | undefined>();
  useEffect(() => {
    if (stage !== "paid" && stage !== "approved") return;
    api.lastDgpsCheck().then(setLastDgps, () => setLastDgps(undefined));
  }, [api, stage]);
  const [archivedCount, setArchivedCount] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  const can = useCan();
  const mayRestore = can("applicants.restore");
  const session = useSession();
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const fetchAll = useCallback(async () => {
    setLoad({ status: "loading" });
    try {
      const [applicants, batches] = await Promise.all([api.listApplicants(), api.listBatches()]);
      setLoad({ status: "ready", applicants, batches });
      const saved = returnedFrom && applicants.find((a) => a.id === returnedFrom.applicantId);
      if (remembered) {
        if (remembered.batch !== "all" && !batches.some((b) => b.id === remembered.batch)) setScope("all");
        const before = saved && remembered.stages.get(saved.id);
        if (before && before !== tabOf(saved)) setMovedTo(tabOf(saved));
      } else {
        setStage(saved ? tabOf(saved) : openingStage(countByStage(applicants)));
      }
    } catch (e) {
      // The sign-in ended: sign in again over the page, then load.
      if (e instanceof ApiSignInRequired && sessionRef.current) {
        await sessionRef.current.reauthenticate();
        return fetchAll();
      }
      setLoad({ status: "error" });
    }
    // returnedFrom and remembered only matter for the first load after coming back, so they aren't dependencies.
  }, [api]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const countArchived = useCallback(() => {
    if (!mayRestore) return;
    api.listApplicants({ archived: true }).then(
      (list) => setArchivedCount(list.length),
      () => undefined,
    );
  }, [api, mayRestore]);
  useEffect(() => countArchived(), [countArchived]);

  // While submitting, the list follows the run without flashing "Connecting…".
  const reloadQuietly = useCallback(async () => {
    try {
      const [applicants, batches] = await Promise.all([api.listApplicants(), api.listBatches()]);
      setLoad((current) => (current.status === "ready" ? { status: "ready", applicants, batches } : current));
    } catch {
      // The next change tries again.
    }
  }, [api]);
  useEffect(() => {
    if (!onApplicantChanged) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onApplicantChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reloadQuietly(), 300);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [onApplicantChanged, reloadQuietly]);
  const view = usePortal(capabilities.desktop ? portal : undefined);
  const runKey = view?.run ? `${view.run.progress?.index}:${view.run.progress?.step}:${Boolean(view.run.result)}` : "";
  useEffect(() => {
    if (runKey) void reloadQuietly();
  }, [runKey, reloadQuietly]);
  // A payment reaching Paid moves its row to the Paid tab (spec 0006).
  // Several tabs since spec 0016: any newly paid tab reloads.
  const paidKey = (view?.payment?.tabs ?? [])
    .filter((t) => t.step === "paid")
    .map((t) => t.applicantId)
    .join(",");
  useEffect(() => {
    if (paidKey) void reloadQuietly();
  }, [paidKey, reloadQuietly]);

  const all = load.status === "ready" ? load.applicants : [];
  const scoped = useMemo(() => inBatch(all, scope), [all, scope]);
  const counts = useMemo(() => countByStage(scoped), [scoped]);
  const visible = useMemo(() => filterApplicants(scoped, { query, stage, source, allStages }), [scoped, query, stage, source, allStages]);
  const searching = query.trim() !== "";
  const elsewhere = useMemo(() => (searching ? filterApplicants(scoped, { query, source }).length - visible.length : 0), [scoped, query, source, searching, visible]);

  // Spec 0022: tell the app where the operator is, for when they come back.
  const listShown = load.status === "ready" && !showArchived;
  const stages = useMemo(() => new Map(all.map((a) => [a.id, tabOf(a)])), [all]);
  const report = useRef(() => {});
  report.current = () => onViewChange?.({ stage, batch: scope, source, query, allStages, scrollY: scrollY.current, issues, stages });
  useEffect(() => {
    if (listShown) report.current();
  }, [listShown, stage, scope, source, query, allStages, issues, stages]);
  useLayoutEffect(() => {
    if (!listShown) return;
    if (scrollY.current > 0) window.scrollTo(0, scrollY.current);
    const onScroll = () => {
      scrollY.current = window.scrollY;
      report.current();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [listShown]);
  const issueSizes = useMemo(() => {
    const sizes = new Map<string, { published: number; history: number }>();
    for (const a of scoped) {
      const tab = tabOf(a);
      if (tab !== "published" && tab !== "history") continue;
      const size = sizes.get(a.gazette?.batch ?? "") ?? { published: 0, history: 0 };
      size[tab] += 1;
      sizes.set(a.gazette?.batch ?? "", size);
    }
    return sizes;
  }, [scoped]);
  const daySizes = useMemo(() => {
    const sizes = new Map<string, { total: number; left: number }>();
    for (const a of scoped) {
      if (a.stage !== "approved") continue;
      const size = sizes.get(approvalDay(a)) ?? { total: 0, left: 0 };
      sizes.set(approvalDay(a), { total: size.total + 1, left: size.left + (a.approvalPage ? 0 : 1) });
    }
    return sizes;
  }, [scoped]);
  const batchSizes = useMemo(() => {
    const sizes: Record<string, number> = {};
    for (const a of all) if (a.batchId) sizes[a.batchId] = (sizes[a.batchId] ?? 0) + 1;
    return sizes;
  }, [all]);

  // Selections that are no longer shown, or no longer ready, don't count.
  const effectiveSelection = pruneSelection(selected, visible);
  const selectedApplicants = visible.filter((a) => effectiveSelection.has(a.id));

  // Choosing a tab also means searching that tab (spec 0022).
  const selectTab = (next: ListTab) => {
    if (next !== stage) setSelected(new Set());
    setStage(next);
    setAllStages(false);
  };

  /** Spec 0013, 0023: makes the pages, then moves those made to History. */
  const makePages = async (applicants: ApplicantSummary[]) => {
    if (!portal) return;
    const requests = applicants
      .filter((a) => a.stage === "published" && a.gazette && a.dgps?.registrationNumber && a.applicationId)
      .map((a) => ({ id: a.id, applicationId: a.applicationId!, registrationNumber: a.dgps!.registrationNumber!, name: fullName(a.newName), batch: a.gazette!.batch, ...(a.serial !== undefined ? { serial: formatSerial(a.serial) } : {}) }));
    setGazette({ progress: "Choose where to save…" });
    let result: GazettePagesResult | undefined;
    try {
      result = await portal.gazettePages(requests, (progress) => setGazette({ progress }));
    } catch (e) {
      setGazette({ error: e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't make the gazette pages." });
      return;
    }
    if (!result?.madeIds.length) return setGazette(result ? { result } : undefined);
    const made = new Set(result.madeIds);
    const moving = applicants.filter((a) => made.has(a.id) && tabOf(a) === "published");
    try {
      await api.markGazettePages(result.madeIds, true);
      setSelected(new Set());
      setGazette({ result, ...(moving.length ? { after: `${moving.length === 1 ? "It's" : "They're"} in History now.` } : {}) });
      void reloadQuietly();
    } catch {
      // The files are safe; leave those not in History ticked, ready for Mark as made.
      setSelected(new Set(moving.map((a) => a.id)));
      setGazette({ result, after: `The pages are saved, but the list couldn't be updated.${moving.length ? " Press Mark as made below." : ""}` });
    }
  };

  /** Spec 0027: makes DGPS's approval pages, then marks those made as printed. */
  const makeApprovals = async (applicants: ApplicantSummary[]) => {
    if (!portal) return;
    const requests = applicants
      .filter((a) => a.dgps?.registrationNumber && a.applicationId)
      .map((a) => ({ id: a.id, applicationId: a.applicationId!, registrationNumber: a.dgps!.registrationNumber!, name: fullName(a.newName), ...(a.serial !== undefined ? { serial: formatSerial(a.serial) } : {}) }));
    setGazette({ progress: "Choose where to save…" });
    let result: ApprovalPagesResult | undefined;
    try {
      result = await portal.approvalPages(requests, (progress) => setGazette({ progress }));
    } catch (e) {
      setGazette({ error: e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't make the approval pages." });
      return;
    }
    if (!result) return setGazette(undefined);
    const summary = approvalSummary(result);
    if (!result.madeIds.length) return setGazette({ result, summary });
    const made = new Set(result.madeIds);
    try {
      await api.markApprovalPages(result.madeIds, true);
      setSelected(new Set());
      setGazette({ result, summary });
      void reloadQuietly();
    } catch {
      // The files are safe; leave those not marked ticked, ready for Mark as printed.
      const unmarked = applicants.filter((a) => made.has(a.id) && a.stage === "approved" && !a.approvalPage);
      setSelected(new Set(unmarked.map((a) => a.id)));
      setGazette({ result, summary, after: `The pages are saved, but the list couldn't be updated.${unmarked.length ? " Press Mark as printed below." : ""}` });
    }
  };

  const markPrinted = async (applicants: ApplicantSummary[], printed: boolean) => {
    // Those already printed keep their date.
    const changing = applicants.filter((a) => Boolean(a.approvalPage) !== printed);
    try {
      await api.markApprovalPages(changing.map((a) => a.id), printed);
      setSelected(new Set());
      setChangeNote(`${changing.length} ${changing.length === 1 ? "applicant is" : "applicants are"} marked as ${printed ? "printed" : "not printed"}.`);
      void reloadQuietly();
    } catch (e) {
      setChangeNote(e instanceof Error ? e.message : "Couldn't mark them. Try again.");
    }
  };

  const markPages = async (applicants: ApplicantSummary[], made: boolean) => {
    await api.markGazettePages(applicants.map((a) => a.id), made);
    setSelected(new Set());
    const n = applicants.length;
    setChangeNote(`${n} ${n === 1 ? "applicant is" : "applicants are"} ${made ? "in History now" : "back in Published"}.`);
    void reloadQuietly();
  };

  const isEmpty = load.status === "ready" && load.applicants.length === 0;
  const header = (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Gazette: change of name</h1>
        {capabilities.desktop && portal && view && <PortalStrip portal={portal} view={view} />}
      </div>
      <div className={styles.headerActions}>
        {mayRestore && archivedCount > 0 && !showArchived && (
          <Button variant="quiet" onClick={() => setShowArchived(true)}>
            Archived ({archivedCount})
          </Button>
        )}
        {/* The empty state has its own New applicant button; one clear action is enough. */}
        {!isEmpty && can("applicants.create") && (
          <Button variant="primary" onClick={onNewApplicant}>
            New applicant
          </Button>
        )}
      </div>
    </header>
  );

  if (load.status === "loading") {
    return (
      <main className={styles.page}>
        {header}
        <Connecting />
      </main>
    );
  }
  if (load.status === "error") {
    return (
      <main className={styles.page}>
        {header}
        <Unreachable onRetry={() => void fetchAll()} />
      </main>
    );
  }
  if (showArchived) {
    return (
      <main className={styles.page}>
        {header}
        <ArchivedList
          api={api}
          onBack={() => {
            setShowArchived(false);
            countArchived();
          }}
          onRestored={(_a, message) => {
            setChangeNote(message);
            setArchivedCount((n) => Math.max(0, n - 1));
            void reloadQuietly();
          }}
        />
      </main>
    );
  }
  if (isEmpty) {
    return (
      <main className={styles.page}>
        {header}
        <NoApplicants {...(can("applicants.create") ? { onNewApplicant } : {})} />
      </main>
    );
  }

  return (
    <main className={styles.page}>
      {header}
      {returnedFrom && (
        <p role="status" className={styles.saved}>
          {returnedFrom.message}
          {movedTo && ` Now in ${TAB_LABELS[movedTo]}.`}
        </p>
      )}
      {changeNote && (
        <p role="status" className={styles.saved}>
          {changeNote}
        </p>
      )}
      <MovedBackNotice applicants={all} desktop={capabilities.desktop} onAction={onAction} />
      <div className={styles.filters}>
        {load.batches.length > 0 && (
          <BatchSelector
            batches={load.batches}
            sizes={batchSizes}
            selected={scope}
            onSelect={(s) => {
              setScope(s);
              setStage(openingStage(countByStage(inBatch(all, s))));
            }}
          />
        )}
        <StageTabs counts={counts} selected={stage} onSelect={selectTab} controls={LIST_ID} inactive={allStages && searching} />
      </div>
      {capabilities.desktop && portal && (stage === "submitted" || stage === "needs_fix") && (
        <div className={styles.paymentsBar}>
          <Button
            variant="quiet"
            onClick={() => {
              setPaymentsNote("Checking the portal…");
              portal.checkPayments().then(
                ({ paid, receiptsMissing }) => {
                  setPaymentsNote(
                    paid === 0
                      ? "The portal shows no new payments."
                      : `${paid} moved to Paid.${receiptsMissing ? ` Aaple Sarkar showed no receipt for ${receiptsMissing}.` : ""}`,
                  );
                  void reloadQuietly();
                },
                (e: unknown) => setPaymentsNote(e instanceof Error ? e.message : "Couldn't check the portal."),
              );
            }}
          >
            Check payments
          </Button>
          <span role="status" className={styles.paymentsNote}>
            {paymentsNote ?? "Finds payments the portal shows, including ones made outside the app."}
          </span>
        </div>
      )}
      {/* Paid: DGPS's decision; Approved: printed in the gazette yet (spec 0013). Same check. */}
      {(stage === "paid" || stage === "approved") && (
        <div className={styles.paymentsBar}>
          {capabilities.desktop && portal && can("applicants.pay") && (
            <Button
              variant="quiet"
              onClick={() => {
                setDgpsNote("Asking DGPS…");
                portal.checkDgps().then(
                  (run) => {
                    setDgpsNote(dgpsRunResult(run));
                    setLastDgps(run);
                    void reloadQuietly();
                  },
                  (e: unknown) => setDgpsNote(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't reach DGPS."),
                );
              }}
            >
              Check status
            </Button>
          )}
          <span role="status" className={styles.paymentsNote}>
            {dgpsNote ?? (lastDgps === undefined ? "" : lastCheckLine(lastDgps))}
          </span>
        </div>
      )}
      {gazette && (
        <div className={styles.gazetteNote} role="status">
          {gazette.progress && <p className={styles.gazetteText}>{gazette.progress}</p>}
          {gazette.error && <p className={styles.gazetteText}>{gazette.error}</p>}
          {gazette.result && (
            <>
              <p className={styles.gazetteText}>{gazette.summary ?? gazetteSummary(gazette.result)}</p>
              {gazette.after && <p className={styles.gazetteAfter}>{gazette.after}</p>}
              {gazette.result.problems.length > 0 && (
                <ul className={styles.gazetteProblems}>
                  {gazette.result.problems.map((p) => (
                    <li key={p.registrationNumber}>
                      {p.name}: {p.reason}
                    </li>
                  ))}
                </ul>
              )}
              {gazette.result.made > 0 && portal && (
                <Button variant="secondary" onClick={() => void portal.gazetteShow(gazette.result!.folder)}>
                  Show files
                </Button>
              )}
            </>
          )}
          {!gazette.progress && (
            <Button variant="quiet" onClick={() => setGazette(undefined)}>
              Done
            </Button>
          )}
        </div>
      )}
      <ApplicantList
        id={LIST_ID}
        applicants={visible}
        total={scoped.length}
        query={query}
        onQuery={setQuery}
        stage={stage}
        allStages={allStages}
        onAllStages={setAllStages}
        elsewhere={elsewhere}
        source={source}
        onSource={setSource}
        onClearAll={() => {
          setQuery("");
          setSource(undefined);
        }}
        desktop={capabilities.desktop}
        onAction={(kind, a) => (kind === "file_again" ? setFilingAgain(a) : onAction(kind, a))}
        {...(onSecondary ? { onSecondary } : {})}
        onChangeApplication={(a) => {
          setChangeProblem(undefined);
          setChanging(a);
        }}
        onCancelChange={(a) => {
          api.cancelChange(a.id).then(
            () => {
              setChangeNote(`${fullName(a.newName)} is back in Submitted; nothing was changed on the portal.`);
              void reloadQuietly();
            },
            (e: unknown) => setChangeNote(e instanceof Error ? e.message : "Couldn't cancel the change."),
          );
        }}
        onArchive={(a) => setArchiving(a)}
        selected={effectiveSelection}
        onToggleSelected={(a) => setSelected(toggleSelected(effectiveSelection, a, visible))}
        onSelectAll={(on) => setSelected(on ? selectAllShown(visible) : new Set())}
        onSubmit={() => setConfirming(true)}
        onSelectMany={(ids, on) => {
          const next = new Set(effectiveSelection);
          for (const id of ids) if (on) next.add(id); else next.delete(id);
          setSelected(next);
        }}
        makingPages={Boolean(gazette?.progress)}
        issues={issues}
        onIssues={setIssues}
        issueSizes={issueSizes}
        daySizes={daySizes}
        {...(capabilities.desktop && portal
          ? {
              onPay: () => {
                const ids = selectedApplicants.filter((a) => a.stage === "submitted").map((a) => a.id);
                setPaymentsNote("Opening the payments…");
                portal.pay(ids).then(
                  ({ opened, alreadyPaid }) => {
                    setSelected(new Set());
                    const parts = [
                      opened ? `Opened ${opened} ${opened === 1 ? "payment" : "payments"} in the payment window.` : "",
                      alreadyPaid ? `${alreadyPaid} ${alreadyPaid === 1 ? "was" : "were"} already paid and moved to Paid.` : "",
                    ].filter(Boolean);
                    setPaymentsNote(parts.join(" ") || "Nothing to pay.");
                    if (alreadyPaid) void reloadQuietly();
                  },
                  (e: unknown) => setPaymentsNote(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't start the payments."),
                );
              },
              onGazettePages: (applicants: ApplicantSummary[]) => void makePages(applicants),
              onApprovalPages: (applicants: ApplicantSummary[]) => void makeApprovals(applicants),
              onMarkPrinted: (printed: boolean) => void markPrinted(selectedApplicants, printed),
              onMarkMade: (made: boolean) => {
                if (made) {
                  setMarkProblem(undefined);
                  setMarking(selectedApplicants);
                } else {
                  markPages(selectedApplicants, false).catch((e: unknown) => setChangeNote(e instanceof Error ? e.message : "Couldn't move them. Try again."));
                }
              },
            }
          : {})}
        onClearSelection={() => setSelected(new Set())}
      />
      {changing && (
        <Dialog title={`Change ${fullName(changing.newName)}'s application?`} onClose={() => setChanging(undefined)}>
          <p className={styles.changeText}>
            It goes back to Ready to submit. The next Submit updates application {formatApplicationId(changing.applicationId!)} on the portal (same ID, all
            documents uploaded again). Pay isn't available until then.
          </p>
          {changeProblem && (
            <p role="alert" className={styles.changeProblem}>
              {changeProblem}
            </p>
          )}
          <div className={styles.changeButtons}>
            <Button variant="quiet" onClick={() => setChanging(undefined)}>
              Keep it as submitted
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const who = changing;
                api.changeApplication(who.id).then(
                  (a) => {
                    setChanging(undefined);
                    setChangeNote(`${fullName(who.newName)} is in ${STAGE_LABELS[a.stage]}, marked Update on portal. Edit it, then Submit to update ${formatApplicationId(who.applicationId!)}.`);
                    void reloadQuietly();
                  },
                  (e: unknown) => setChangeProblem(e instanceof Error ? e.message : "Couldn't change it. Try again."),
                );
              }}
            >
              Change
            </Button>
          </div>
        </Dialog>
      )}
      {marking && (
        <Dialog title={`Mark ${marking.length} ${marking.length === 1 ? "applicant" : "applicants"} as made?`} onClose={() => setMarking(undefined)}>
          <p className={styles.changeText}>For gazette pages you already have. {marking.length === 1 ? "It moves" : "They move"} to History; no pages are made now.</p>
          {markProblem && (
            <p role="alert" className={styles.changeProblem}>
              {markProblem}
            </p>
          )}
          <div className={styles.changeButtons}>
            <Button variant="quiet" onClick={() => setMarking(undefined)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                void markPages(marking, true).then(
                  () => setMarking(undefined),
                  (e: unknown) => setMarkProblem(e instanceof Error ? e.message : "Couldn't mark them. Try again."),
                )
              }
            >
              Mark as made
            </Button>
          </div>
        </Dialog>
      )}
      {filingAgain && (
        <FileAgainDialog
          api={api}
          applicant={filingAgain}
          onCancel={() => setFilingAgain(undefined)}
          onFiled={(a) => {
            setFilingAgain(undefined);
            setChangeNote(`${fullName(a.newName)} is in ${STAGE_LABELS[a.stage]} as a new application.`);
            void reloadQuietly();
          }}
          {...(capabilities.desktop && folders?.has(filingAgain.id) ? { onViewDocuments: () => onAction("view_documents", filingAgain) } : {})}
        />
      )}
      {archiving && (
        <ArchiveDialog
          api={api}
          applicant={archiving}
          onCancel={() => setArchiving(undefined)}
          onArchived={() => {
            const who = archiving;
            setArchiving(undefined);
            setChangeNote(`${fullName(who.newName)} is archived.${mayRestore ? " Restore it from Archived." : " An Owner can restore it."}`);
            setArchivedCount((n) => n + 1);
            void reloadQuietly();
          }}
        />
      )}
      {confirming && portal && view && locations && (
        <SubmitDialog
          api={api}
          applicants={selectedApplicants}
          status={view.status}
          locations={locations}
          onLogin={() => void portal.login()}
          onCancel={() => setConfirming(false)}
          {...(onLinkFolder ? { onLinkFolder: (id: string) => onLinkFolder(id).then(() => reloadQuietly()) } : {})}
          onLeaveOut={(id) => setSelected((s) => new Set([...s].filter((x) => x !== id)))}
          onSubmit={async (applicants, chosen) => {
            await onSubmitToPortal(applicants, chosen);
            setConfirming(false);
            setSelected(new Set());
            void reloadQuietly();
          }}
        />
      )}
    </main>
  );
}
