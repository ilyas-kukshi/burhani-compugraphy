import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiSignInRequired, type ApiClient } from "@bc/api-client";
import type { ApplicantSummary, Batch, Source, Stage } from "@bc/contracts";
import {
  countByStage,
  filterApplicants,
  inBatch,
  openingStage,
  pruneSelection,
  selectAllShown,
  toggleSelected,
  type BatchScope,
  type NextActionKind,
} from "@bc/core";
import { Button } from "../../../components/Button";
import { useCan, useSession } from "../../../access/SessionContext";
import { ApplicantList } from "./ApplicantList";
import { BatchSelector } from "./BatchSelector";
import { ConfirmSubmitDialog } from "./ConfirmSubmitDialog";
import { PortalSessionStrip, type DesktopState } from "./PortalSessionStrip";
import { StageTabs } from "./StageTabs";
import { Connecting, NoApplicants, Unreachable } from "./states";
import styles from "./Dashboard.module.css";

export interface Capabilities {
  /** True in the desktop app: local folders, portal automation and payment are available. */
  desktop: boolean;
}

export interface DashboardProps {
  api: ApiClient;
  capabilities: Capabilities;
  /** Desktop only: portal session and run progress. */
  desktop?: DesktopState;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onNewApplicant: () => void;
  /** Called after the operator confirms, with the applicants to submit to the portal. */
  onSubmitToPortal: (applicants: ApplicantSummary[]) => void;
  /** Just saved on the applicant page: open on that applicant's tab and show the message. */
  returnedFrom?: { applicantId: string; message: string };
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; applicants: ApplicantSummary[]; batches: Batch[] };

const LIST_ID = "gazette-applicants";

export function Dashboard({ api, capabilities, desktop, onAction, onNewApplicant, onSubmitToPortal, returnedFrom }: DashboardProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [scope, setScope] = useState<BatchScope>("all");
  const [stage, setStage] = useState<Stage>("needs_fix");
  const [source, setSource] = useState<Source | undefined>();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const can = useCan();
  const session = useSession();
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const fetchAll = useCallback(async () => {
    setLoad({ status: "loading" });
    try {
      const [applicants, batches] = await Promise.all([api.listApplicants(), api.listBatches()]);
      setLoad({ status: "ready", applicants, batches });
      setScope("all");
      const saved = returnedFrom && applicants.find((a) => a.id === returnedFrom.applicantId);
      setStage(saved ? saved.stage : openingStage(countByStage(applicants)));
    } catch (e) {
      // The sign-in ended: sign in again over the page, then load.
      if (e instanceof ApiSignInRequired && sessionRef.current) {
        await sessionRef.current.reauthenticate();
        return fetchAll();
      }
      setLoad({ status: "error" });
    }
    // returnedFrom only matters for the first load after coming back, so it isn't a dependency.
  }, [api]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const all = load.status === "ready" ? load.applicants : [];
  const scoped = useMemo(() => inBatch(all, scope), [all, scope]);
  const counts = useMemo(() => countByStage(scoped), [scoped]);
  const visible = useMemo(() => filterApplicants(scoped, { query, stage, source }), [scoped, query, stage, source]);
  const batchSizes = useMemo(() => {
    const sizes: Record<string, number> = {};
    for (const a of all) if (a.batchId) sizes[a.batchId] = (sizes[a.batchId] ?? 0) + 1;
    return sizes;
  }, [all]);

  // Selections that are no longer shown, or no longer ready, don't count.
  const effectiveSelection = pruneSelection(selected, visible);
  const selectedApplicants = visible.filter((a) => effectiveSelection.has(a.id));

  const isEmpty = load.status === "ready" && load.applicants.length === 0;
  const header = (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Gazette: change of name</h1>
        {capabilities.desktop && desktop && <PortalSessionStrip {...desktop} />}
      </div>
      {/* The empty state has its own New applicant button; one clear action is enough. */}
      {!isEmpty && can("applicants.create") && (
        <Button variant="primary" onClick={onNewApplicant}>
          New applicant
        </Button>
      )}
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
        </p>
      )}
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
        <StageTabs counts={counts} selected={stage} onSelect={setStage} controls={LIST_ID} inactive={query.trim() !== ""} />
      </div>
      <ApplicantList
        id={LIST_ID}
        applicants={visible}
        total={scoped.length}
        query={query}
        onQuery={setQuery}
        searchingAllStages={query.trim() !== ""}
        source={source}
        onSource={setSource}
        onClearAll={() => {
          setQuery("");
          setSource(undefined);
        }}
        desktop={capabilities.desktop}
        onAction={onAction}
        selected={effectiveSelection}
        onToggleSelected={(a) => setSelected(toggleSelected(effectiveSelection, a))}
        onSelectAll={(on) => setSelected(on ? selectAllShown(visible) : new Set())}
        onSubmit={() => setConfirming(true)}
        onClearSelection={() => setSelected(new Set())}
      />
      {confirming && (
        <ConfirmSubmitDialog
          applicants={selectedApplicants}
          loggedIn={desktop?.session.loggedIn ?? false}
          onLogin={desktop?.onLogin}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            setSelected(new Set());
            onSubmitToPortal(selectedApplicants);
          }}
        />
      )}
    </main>
  );
}
