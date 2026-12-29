import { useCallback, useEffect, useState } from "react";
import type { Applicant, FolderView, SignatureBox } from "@bc/contracts";
import type { ApiClient } from "@bc/api-client";
import { evaluateDocuments, rejectedByDgps, reportFromView, slotLabel, tabLabel, weddingCardIn, type DocumentCheck } from "@bc/core";
import { Button } from "../../../components/Button";
import { useCan } from "../../../access/SessionContext";
import type { DesktopDocuments } from "./adapter";
import { SignaturesDialog } from "./SignaturesDialog";
import styles from "./DocumentsPage.module.css";

export interface DocumentsPageProps {
  api: ApiClient;
  applicantId: string;
  documents: DesktopDocuments;
  onBack: () => void;
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; applicant: Applicant; view: FolderView | undefined };

const fullName = (a: Applicant) => [a.newName.first, a.newName.middle, a.newName.last].filter(Boolean).join(" ");
const MARK: Record<DocumentCheck["status"], string> = { ok: "✓", confirmed: "✓", warning: "!", decide: "?", problem: "✕" };

/** "See what's missing" (spec 0004): every document check for one applicant, with what to do. Desktop only. */
export function DocumentsPage({ api, applicantId, documents, onBack }: DocumentsPageProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [busy, setBusy] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  const [signatures, setSignatures] = useState(false);
  const can = useCan();

  const refresh = useCallback(async () => {
    try {
      const [applicant, view] = await Promise.all([api.getApplicant(applicantId), documents.view(applicantId)]);
      setLoad({ status: "ready", applicant, view });
    } catch {
      setLoad({ status: "error" });
    }
  }, [api, applicantId, documents]);

  useEffect(() => {
    void refresh();
    return documents.onChange((id) => id === applicantId && void refresh());
  }, [refresh, documents, applicantId]);

  if (load.status === "loading") return <main className={styles.page}><p className={styles.muted}>Loading…</p></main>;
  if (load.status === "error") {
    return (
      <main className={styles.page}>
        <p role="alert" className={styles.problem}>Can't reach the server. Check the connection and try again.</p>
        <Button onClick={() => void refresh()}>Try again</Button>
      </main>
    );
  }

  const { applicant, view } = load;
  const mayEdit = can("applicants.edit", applicant);
  const act = async (key: string, run: () => Promise<unknown>) => {
    setBusy(key);
    setProblem(undefined);
    try {
      await run();
      await refresh();
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "Couldn't save. Check the connection and try again.");
    } finally {
      setBusy(undefined);
    }
  };
  const link = () => act("link", () => documents.link(applicantId));

  const header = (
    <header className={styles.head}>
      <Button variant="quiet" className={styles.back} onClick={onBack}>
        Back to dashboard
      </Button>
      <h1 className={styles.title}>Documents for {fullName(applicant)}</h1>
      <p className={styles.muted}>Stage: {tabLabel(applicant)}</p>
    </header>
  );

  if (!view || !view.found) {
    return (
      <main className={styles.page}>
        {header}
        <section className={styles.empty}>
          <p className={styles.lead}>
            {!view
              ? applicant.documents?.report?.folderFound
                ? "This applicant's folder is linked on another computer. Link a copy of it here to check it on this one."
                : "No documents folder is linked yet."
              : "Can't find the documents folder. It may have been moved or renamed. Link it again."}
          </p>
          {mayEdit && (
            <Button variant="primary" onClick={() => void link()} disabled={busy === "link"}>
              {view ? "Link folder again" : "Link folder"}
            </Button>
          )}
          <p className={styles.muted}>Name each file for its slot, for example: photo, form, aadhaar, pp-pan, ap-eb, aff, mc, wc.</p>
        </section>
      </main>
    );
  }

  const result = evaluateDocuments({
    details: applicant.details,
    report: reportFromView(view),
    confirmations: applicant.documents?.confirmations ?? [],
    marks: applicant.documents?.signatureMarks ?? [],
    updatingOnPortal: Boolean(applicant.portalUpdate),
  });
  const outstanding = result.total - result.checked;
  const required = result.checks.filter((c) => !c.optional);
  const signatureChecks = result.checks.filter((c) => c.optional);
  /** Spec 0015: a wedding card is uploaded in another document's place; say which. */
  const labelOf = (check: DocumentCheck) => {
    if (check.status === "warning" || check.status === "confirmed") return "To confirm";
    const files = view.slots.find((s) => s.slot === check.id)?.files ?? [];
    return check.id.startsWith("legal:") && weddingCardIn(files) ? `Wedding card (uploaded as ${check.label})` : check.label;
  };
  const slotOf = (group: string) => view.slots.filter((s) => s.slot === group || s.slot.startsWith(`${group}:`));

  const detail = (check: DocumentCheck) => {
    const files = slotOf(check.id);
    if (files.length === 0) return undefined;
    return files.map((s) => (
      <span key={s.slot} className={styles.file}>
        {s.files.join(", ")}
        {s.prepared?.note && <span className={styles.note}> → {s.prepared.note}</span>}
        {s.prepared && (
          <Button variant="quiet" className={styles.inline} onClick={() => void documents.viewPrepared(applicantId, s.slot)}>
            View
          </Button>
        )}
      </span>
    ));
  };

  const checkRow = (check: DocumentCheck) => (
          <li key={check.id} className={styles.check} data-status={check.status}>
            <span className={styles.mark} aria-hidden="true">
              {MARK[check.status]}
            </span>
            <span className={styles.label}>{labelOf(check)}</span>
            <span className={styles.body}>
              {detail(check)}
              {check.message && <span className={styles.message}>{check.message}</span>}
              {check.status === "confirmed" && <span className={styles.note}>Confirmed by {check.by}.</span>}
              {check.box && check.status === "ok" && check.by && <span className={styles.note}>Marked signed by {check.by}.</span>}
            </span>
            <span className={styles.actions}>
              {check.status === "warning" && mayEdit && (
                <Button
                  variant="secondary"
                  disabled={busy === check.id}
                  onClick={() => void act(check.id, () => api.confirmWarning(applicantId, { rule: check.rule!, fingerprint: check.fingerprint! }))}
                >
                  Confirm anyway
                </Button>
              )}
              {check.box && check.id === result.checks.find((c) => c.box)?.id && view.signatures && (
                <Button variant={result.checks.some((c) => c.status === "decide") ? "secondary" : "quiet"} onClick={() => setSignatures(true)}>
                  Check signatures
                </Button>
              )}
            </span>
          </li>
  );

  return (
    <main className={styles.page}>
      {header}
      <div className={styles.folder}>
        <span className={styles.path} title={view.folder}>
          <bdi>{view.folder}</bdi>
        </span>
        <Button variant="quiet" onClick={() => void documents.openFolder(applicantId)}>
          Open folder
        </Button>
        {mayEdit && (
          <Button variant="quiet" onClick={() => void link()} disabled={busy === "link"}>
            Link a different folder
          </Button>
        )}
      </div>

      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}

      <ul className={styles.checks} aria-label="Document checks">
        {required.map(checkRow)}
        {view.problems.map((p) => (
          <li key={p.message} className={styles.check} data-status="problem">
            <span className={styles.mark} aria-hidden="true">
              ✕
            </span>
            <span className={styles.label}>{p.file ? "Unknown file" : slotLabel(p.slot!).replace(/^./, (c) => c.toUpperCase())}</span>
            <span className={styles.body}>
              <span className={styles.message}>{p.message}</span>
            </span>
            <span className={styles.actions} />
          </li>
        ))}
        {view.slots
          .filter((s) => s.problem)
          .map((s) => (
            <li key={s.slot} className={styles.check} data-status="problem">
              <span className={styles.mark} aria-hidden="true">
                ✕
              </span>
              <span className={styles.label}>{slotLabel(s.slot).replace(/^./, (c) => c.toUpperCase())}</span>
              <span className={styles.body}>
                <span className={styles.message}>{s.problem}</span>
              </span>
              <span className={styles.actions} />
            </li>
          ))}
      </ul>

      {signatureChecks.length > 0 && (
        <section aria-labelledby="signatures-optional">
          <h2 id="signatures-optional" className={styles.subhead}>
            Signatures (optional)
          </h2>
          <ul className={styles.checks} aria-labelledby="signatures-optional">
            {signatureChecks.map(checkRow)}
          </ul>
        </section>
      )}

      <p className={styles.summary} role="status" data-done={outstanding === 0 || undefined}>
        {outstanding === 0
          ? applicant.stage === "ready_to_submit"
            ? "Everything's in order. This applicant is ready to submit."
            : rejectedByDgps(applicant)
              ? "The documents are in order. Go back and press File again to file a new application."
              : "The documents are in order."
          : outstanding === 1
            ? "1 thing to sort out before this applicant is ready to submit."
            : `${outstanding} things to sort out before this applicant is ready to submit.`}
      </p>

      {signatures && view.signatures && (
        <SignaturesDialog
          boxes={result.checks.filter((c) => c.box).map((c) => ({ box: c.box as SignatureBox, check: c }))}
          image={(box) => documents.signatureImage(applicantId, box)}
          canMark={mayEdit}
          problem={view.signatures.problem}
          onMark={(box, signed) => act(`mark:${box}`, () => api.markSignature(applicantId, { box, scan: view.signatures!.scan, signed }))}
          onClose={() => setSignatures(false)}
        />
      )}
    </main>
  );
}
