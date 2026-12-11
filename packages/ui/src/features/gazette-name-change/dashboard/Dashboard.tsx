import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { ApplicantSummary, Batch, Source, Stage } from "@bc/contracts";
import {
  countByStage,
  filterApplicants,
  inBatch,
  needsAttention,
  needsFixIds,
  pruneSelection,
  selectAllShown,
  shouldExpandNeedsAttention,
  toggleSelected,
  type BatchScope,
  type NextActionKind,
} from "@bc/core";
import { Button } from "../../../components/Button";
import { ApplicantList } from "./ApplicantList";
import { BatchSelector } from "./BatchSelector";
import { ConfirmSubmitDialog } from "./ConfirmSubmitDialog";
import { NeedsAttention } from "./NeedsAttention";
import { PortalSessionStrip, type DesktopState } from "./PortalSessionStrip";
import { StageTabs } from "./StageTabs";
import { Connecting, NoApplicants, Unreachable } from "./states";
import styles from "./Dashboard.module.css";

export interface Capabilities {
  /** True in the desktop app: local folders, portal automation and payment are available. */
  desktop: boolean;
}

/** Remembers which Needs fix applicants this person has already been shown. */
export interface SeenStore {
  load(): string[];
  save(ids: string[]): void;
}

const SEEN_KEY = "bc.gazette-name-change.needs-fix-seen";

/** Default store: this browser or desktop app's local storage. Storage can be unavailable; then nothing is remembered. */
export const localSeenStore: SeenStore = {
  load() {
    try {
      const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(SEEN_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  },
  save(ids) {
    try {
      globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify(ids));
    } catch {
      /* storage full or blocked: fine, the panel just opens again next time */
    }
  },
};

export interface DashboardProps {
  api: ApiClient;
  capabilities: Capabilities;
  /** Desktop only: portal session and run progress. */
  desktop?: DesktopState;
  seenStore?: SeenStore;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onNewApplicant: () => void;
  /** Called after the operator confirms, with the applicants to submit to the portal. */
  onSubmitToPortal: (applicants: ApplicantSummary[]) => void;
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; applicants: ApplicantSummary[]; batches: Batch[] };

const LIST_ID = "gazette-applicants";

export function Dashboard({ api, capabilities, desktop, seenStore = localSeenStore, onAction, onNewApplicant, onSubmitToPortal }: DashboardProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [scope, setScope] = useState<BatchScope>("all");
  const [stage, setStage] = useState<Stage | undefined>();
  const [source, setSource] = useState<Source | undefined>();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [attentionOpen, setAttentionOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoad({ status: "loading" });
    try {
      const [applicants, batches] = await Promise.all([api.listApplicants(), api.listBatches()]);
      setLoad({ status: "ready", applicants, batches });
      // Open Needs attention by itself only for applicants this person hasn't been shown in Needs fix.
      if (shouldExpandNeedsAttention(applicants, new Set(seenStore.load()))) {
        setAttentionOpen(true);
        seenStore.save([...needsFixIds(applicants)]);
      }
    } catch {
      setLoad({ status: "error" });
    }
  }, [api, seenStore]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const all = load.status === "ready" ? load.applicants : [];
  const scoped = useMemo(() => inBatch(all, scope), [all, scope]);
  const counts = useMemo(() => countByStage(scoped), [scoped]);
  const attention = useMemo(() => needsAttention(scoped), [scoped]);
  const visible = useMemo(() => filterApplicants(scoped, { query, stage, source }), [scoped, query, stage, source]);
  const batchSizes = useMemo(() => {
    const sizes: Record<string, number> = {};
    for (const a of all) if (a.batchId) sizes[a.batchId] = (sizes[a.batchId] ?? 0) + 1;
    return sizes;
  }, [all]);

  // Selections that are no longer shown, or no longer ready, don't count.
  const effectiveSelection = pruneSelection(selected, visible);
  const selectedApplicants = visible.filter((a) => effectiveSelection.has(a.id));

  const toggleAttention = () => {
    setAttentionOpen((open) => {
      if (!open) seenStore.save([...needsFixIds(all)]);
      return !open;
    });
  };

  const isEmpty = load.status === "ready" && load.applicants.length === 0;
  const header = (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Gazette: change of name</h1>
        {capabilities.desktop && desktop && <PortalSessionStrip {...desktop} />}
      </div>
      {/* The empty state has its own New applicant button; one clear action is enough. */}
      {!isEmpty && (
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
        <NoApplicants onNewApplicant={onNewApplicant} />
      </main>
    );
  }

  return (
    <main className={styles.page}>
      {header}
      <div className={styles.filters}>
        {load.batches.length > 0 && (
          <BatchSelector
            batches={load.batches}
            sizes={batchSizes}
            selected={scope}
            onSelect={(s) => {
              setScope(s);
              setStage(undefined);
            }}
          />
        )}
        <StageTabs counts={counts} selected={stage} onSelect={setStage} controls={LIST_ID} />
      </div>
      <NeedsAttention items={attention} expanded={attentionOpen} onToggle={toggleAttention} desktop={capabilities.desktop} onAction={onAction} />
      <ApplicantList
        id={LIST_ID}
        applicants={visible}
        total={scoped.length}
        query={query}
        onQuery={setQuery}
        source={source}
        onSource={setSource}
        onClearAll={() => {
          setQuery("");
          setStage(undefined);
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
