import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { ApplicantSummary, Batch, Source, Stage } from "@bc/contracts";
import {
  countByStage,
  filterApplicants,
  inBatch,
  needsAttention,
  readyToPay,
  toggleStage,
  type BatchScope,
  type NextActionKind,
} from "@bc/core";
import { Button } from "../../../components/Button";
import { ApplicantList } from "./ApplicantList";
import { BatchSelector } from "./BatchSelector";
import { NeedsAttention } from "./NeedsAttention";
import { PipelineRail } from "./PipelineRail";
import { PortalSessionStrip, type DesktopState } from "./PortalSessionStrip";
import { ReadyToPay } from "./ReadyToPay";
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
  /** Receives the approved applicants in the current batch scope. */
  onPayAll: (approved: ApplicantSummary[]) => void;
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; applicants: ApplicantSummary[]; batches: Batch[] };

export function Dashboard({ api, capabilities, desktop, onAction, onNewApplicant, onPayAll }: DashboardProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [scope, setScope] = useState<BatchScope>("all");
  const [stage, setStage] = useState<Stage | undefined>();
  const [source, setSource] = useState<Source | undefined>();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | undefined>();

  const fetchAll = useCallback(async () => {
    setLoad({ status: "loading" });
    try {
      const [applicants, batches] = await Promise.all([api.listApplicants(), api.listBatches()]);
      setLoad({ status: "ready", applicants, batches });
    } catch {
      setLoad({ status: "error" });
    }
  }, [api]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const all = load.status === "ready" ? load.applicants : [];
  const scoped = useMemo(() => inBatch(all, scope), [all, scope]);
  const counts = useMemo(() => countByStage(scoped), [scoped]);
  const attention = useMemo(() => needsAttention(scoped), [scoped]);
  const toPay = useMemo(() => readyToPay(scoped), [scoped]);
  const visible = useMemo(() => filterApplicants(scoped, { query, stage, source }), [scoped, query, stage, source]);
  const batchSizes = useMemo(() => {
    const sizes: Record<string, number> = {};
    for (const a of all) if (a.batchId) sizes[a.batchId] = (sizes[a.batchId] ?? 0) + 1;
    return sizes;
  }, [all]);

  const toggleApproved = async (applicant: ApplicantSummary, approved: boolean) => {
    setPending((p) => new Set(p).add(applicant.id));
    setNotice(undefined);
    try {
      const updated = approved ? await api.approve(applicant.id) : await api.unapprove(applicant.id);
      setLoad((l) => (l.status === "ready" ? { ...l, applicants: l.applicants.map((a) => (a.id === updated.id ? updated : a)) } : l));
    } catch {
      setNotice("Couldn't update the approval. Check the connection and try again.");
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(applicant.id);
        return next;
      });
    }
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
  if (all.length === 0) {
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
      <PipelineRail counts={counts} selected={stage} onSelect={(s) => setStage((cur) => toggleStage(cur, s))} />
      {notice && (
        <p role="alert" className={styles.notice}>
          {notice}
        </p>
      )}
      <div className={styles.split}>
        <NeedsAttention items={attention} desktop={capabilities.desktop} onAction={onAction} />
        <ReadyToPay
          count={toPay.count}
          totalInr={toPay.totalInr}
          desktop={capabilities.desktop}
          onPayAll={() => onPayAll(scoped.filter((a) => a.stage === "approved"))}
        />
      </div>
      <ApplicantList
        applicants={visible}
        total={scoped.length}
        query={query}
        onQuery={setQuery}
        stage={stage}
        onClearStage={() => setStage(undefined)}
        source={source}
        onSource={setSource}
        onClearAll={() => {
          setQuery("");
          setStage(undefined);
          setSource(undefined);
        }}
        desktop={capabilities.desktop}
        onAction={onAction}
        onToggleApproved={(a, approved) => void toggleApproved(a, approved)}
        pendingIds={pending}
      />
    </main>
  );
}
