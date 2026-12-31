import { useCallback, useEffect, useState } from "react";
import { SLOT_KINDS, type Applicant, type FolderView, type SignatureBox, type SlotGroup, type SlotId } from "@bc/contracts";
import type { ApiClient } from "@bc/api-client";
import { evaluateDocuments, rejectedByDgps, reportFromView, tabLabel, weddingCardIn, type DocumentCheck } from "@bc/core";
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

/** The portal's sections, in its order (spec 0026). */
const SECTIONS: Array<{ group: SlotGroup; title: string }> = [
  { group: "photo", title: "Photo" },
  { group: "photo_proof", title: "Photo proof" },
  { group: "address_proof", title: "Address proof" },
  { group: "age_proof", title: "Age proof" },
  { group: "legal", title: "Legal documents" },
  { group: "application_form", title: "Application form" },
];
const groupOf = (slot: SlotId) => slot.split(":")[0] as SlotGroup;
const titleOf = (slot: SlotId) => SECTIONS.find((s) => s.group === groupOf(slot))!.title;
/** "Driving licence"; nothing for the photo and the application form, whose section says it. */
const kindName = (slot: SlotId) => {
  const kind = slot.split(":")[1];
  if (!kind) return undefined;
  return kind === "lc-bonafide" ? "LC / bonafide" : kind.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
};
const placeInSection = (slot: SlotId) => (SLOT_KINDS[groupOf(slot)] as readonly string[]).indexOf(slot.split(":")[1] ?? "");

/** One line of a section: a place a file goes, something missing or wrong, or something to confirm. */
interface Line {
  key: string;
  status: DocumentCheck["status"];
  name?: string | undefined;
  slot?: SlotId;
  files?: string[];
  message?: string | undefined;
  check?: DocumentCheck;
}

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
  const signatureChecks = result.checks.filter((c) => c.optional);

  /** Spec 0015: a wedding card is uploaded in another document's place; say which. */
  const nameOf = (slot: SlotId, files: string[]) => (groupOf(slot) === "legal" && weddingCardIn(files) ? `Wedding card (uploaded as ${kindName(slot)})` : kindName(slot));
  /** The other sections a line's file is uploaded in too (spec 0026). */
  const alsoIn = (slot: SlotId, files: string[]) => view.slots.filter((s) => s.slot !== slot && s.prepared && s.files.some((f) => files.includes(f))).map((s) => titleOf(s.slot));

  const sections: Array<{ title: string; lines: Line[] }> = SECTIONS.map(({ group, title }) => {
    const lines: Line[] = [
      ...view.slots.filter((s) => groupOf(s.slot) === group).map((s) => ({ key: s.slot, slot: s.slot, status: s.problem ? ("problem" as const) : ("ok" as const), name: nameOf(s.slot, s.files), files: s.files, message: s.problem })),
      ...view.problems.flatMap((p) => (p.slot && groupOf(p.slot) === group ? [{ key: p.message, slot: p.slot, status: "problem" as const, name: kindName(p.slot), message: p.message }] : [])),
    ].sort((x, y) => placeInSection(x.slot) - placeInSection(y.slot));
    const needed = result.checks.find((c) => c.id === group);
    // "No photo" beside "Two files for the photo" would contradict it: the file problem says what to do.
    if (lines.length === 0 && needed?.message) lines.push({ key: group, status: needed.status, message: needed.message });
    return { title, lines };
  });
  const lineFor = (c: DocumentCheck): Line => ({ key: c.id, status: c.status, message: c.message, check: c });
  sections.push(
    { title: "Not uploaded", lines: view.problems.flatMap((p) => (p.slot ? [] : [{ key: p.message, status: "problem" as const, message: p.message }])) },
    { title: "For the update", lines: result.checks.filter((c) => c.id === "pdf_on_update").map(lineFor) },
    { title: "To confirm", lines: result.checks.filter((c) => c.rule).map(lineFor) },
  );
  const outstanding = sections.flatMap((s) => s.lines).filter((l) => l.status !== "ok" && l.status !== "confirmed").length;

  const uploaded = view.slots.filter((s) => s.prepared);
  const fileCount = new Set(uploaded.flatMap((s) => s.files)).size;
  const counts = `${fileCount} ${fileCount === 1 ? "file goes" : "files go"} to ${uploaded.length} ${uploaded.length === 1 ? "place" : "places"} on the portal.`;

  const fileDetail = (slot: SlotId, files: string[]) => {
    const prepared = view.slots.find((s) => s.slot === slot)?.prepared;
    const also = prepared ? alsoIn(slot, files) : [];
    return (
      <span className={styles.file}>
        {files.join(", ")}
        {prepared?.note && <span className={styles.note}> → {prepared.note}</span>}
        {also.length > 0 && <span className={styles.also}>also in {also.join(" and ")}</span>}
      </span>
    );
  };

  const lineRow = (line: Line) => (
    <li key={line.key} className={styles.line} data-status={line.status}>
      <span className={styles.mark} aria-hidden="true">
        {MARK[line.status]}
      </span>
      {line.name && <span className={styles.name}>{line.name}</span>}
      <span className={styles.body} data-wide={!line.name || undefined}>
        {line.slot && line.files && fileDetail(line.slot, line.files)}
        {line.message && <span className={styles.message}>{line.message}</span>}
        {line.check?.status === "confirmed" && <span className={styles.note}>Confirmed by {line.check.by}.</span>}
      </span>
      <span className={styles.actions}>
        {line.slot && line.files && line.status === "ok" && (
          <Button variant="quiet" className={styles.inline} onClick={() => void documents.viewPrepared(applicantId, line.slot!)}>
            View
          </Button>
        )}
        {line.check?.status === "warning" && mayEdit && (
          <Button
            variant="secondary"
            disabled={busy === line.key}
            onClick={() => void act(line.key, () => api.confirmWarning(applicantId, { rule: line.check!.rule!, fingerprint: line.check!.fingerprint! }))}
          >
            Confirm anyway
          </Button>
        )}
      </span>
    </li>
  );

  const signatureRow = (check: DocumentCheck) => (
          <li key={check.id} className={styles.check} data-status={check.status}>
            <span className={styles.mark} aria-hidden="true">
              {MARK[check.status]}
            </span>
            <span className={styles.label}>{check.label}</span>
            <span className={styles.body}>
              {check.message && <span className={styles.message}>{check.message}</span>}
              {check.box && check.status === "ok" && check.by && <span className={styles.note}>Marked signed by {check.by}.</span>}
            </span>
            <span className={styles.actions}>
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

      {uploaded.length > 0 && <p className={styles.muted}>{counts}</p>}

      <ul className={styles.checks} aria-label="Document checks">
        {sections
          .filter((s) => s.lines.length > 0)
          .map((s) => (
            <li key={s.title} className={styles.section}>
              <span className={styles.label}>{s.title}</span>
              <ul className={styles.lines} aria-label={s.title}>
                {s.lines.map(lineRow)}
              </ul>
            </li>
          ))}
      </ul>

      {signatureChecks.length > 0 && (
        <section aria-labelledby="signatures-optional">
          <h2 id="signatures-optional" className={styles.subhead}>
            Signatures (optional)
          </h2>
          <ul className={styles.checks} aria-labelledby="signatures-optional">
            {signatureChecks.map(signatureRow)}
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
