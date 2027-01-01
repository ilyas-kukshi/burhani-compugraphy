import { useEffect, useRef } from "react";
import { SOURCES, type ApplicantSummary, type Source } from "@bc/contracts";
import { dgpsLine, gazetteOverdue, publishedLine } from "./dgpsText";
import { CopyNumber } from "../../../components/CopyNumber";
import { formatSerial, selectionKind, detailsEditable, formatApplicationId, fullName, isSelectable, nextAction, rejectedByDgps, TAB_LABELS, tabLabel, type ListTab, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { ApprovalDays } from "./ApprovalDays";
import { GazetteIssues } from "./GazetteIssues";
import type { IssuesView } from "./view";
import { NamePair } from "./NamePair";
import { DocumentsLine } from "./DocumentsLine";
import { FiledAgainLine, FiledAgainTag } from "./FiledAgain";
import { PreparingChecklist } from "./PreparingChecklist";
import { useLinkedFolders } from "../documents/adapter";
import { useCan } from "../../../access/SessionContext";
import { isAvailable, permissionFor } from "./actions";
import styles from "./ApplicantList.module.css";

export const SOURCE_LABELS: Record<Source, string> = {
  generated_form: "Generated form",
  handwritten_form: "Handwritten form",
  agent_typed_form: "Agent typed form",
};

const updated = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

interface Props {
  id: string;
  applicants: ApplicantSummary[];
  total: number;
  query: string;
  onQuery: (query: string) => void;
  /** The open tab. */
  stage: ListTab;
  /** Spec 0022: a search looks in every stage, not just the open tab. */
  allStages: boolean;
  onAllStages: (all: boolean) => void;
  /** How many more applicants match the search in other stages. */
  elsewhere: number;
  source: Source | undefined;
  onSource: (source: Source | undefined) => void;
  onClearAll: () => void;
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onSecondary?: (kind: "what_happened" | "open_on_portal", applicant: ApplicantSummary) => void;
  /** Spec 0010: Change a submitted application / cancel a change not yet edited. */
  onChangeApplication?: (applicant: ApplicantSummary) => void;
  onCancelChange?: (applicant: ApplicantSummary) => void;
  /** Spec 0011: archive (soft delete). */
  onArchive?: (applicant: ApplicantSummary) => void;
  selected: ReadonlySet<string>;
  onToggleSelected: (applicant: ApplicantSummary) => void;
  onSelectAll: (all: boolean) => void;
  onSubmit: () => void;
  /** Spec 0013: make gazette pages for the selected Published applicants (desktop). */
  onGazettePages?: (applicants: ApplicantSummary[]) => void;
  /** Pages are being made. */
  makingPages: boolean;
  /** Spec 0023: mark the selected as made (Published) or not made after all (History). */
  onMarkMade?: (made: boolean) => void;
  /** Ticks or unticks several at once: a whole gazette issue. */
  onSelectMany: (ids: string[], on: boolean) => void;
  issues: IssuesView;
  onIssues: (view: IssuesView) => void;
  /** How many of each gazette issue are in Published and in History. */
  issueSizes: ReadonlyMap<string, { published: number; history: number }>;
  /** Spec 0027: make DGPS's approval pages for these applicants (desktop). */
  onApprovalPages?: (applicants: ApplicantSummary[]) => void;
  /** Spec 0027: mark the selected as printed, or not printed after all. */
  onMarkPrinted?: (printed: boolean) => void;
  /** How many approvals were seen each day, and how many of them aren't printed. */
  daySizes: ReadonlyMap<string, { total: number; left: number }>;
  /** Spec 0016: pay the selected Submitted applicants, one tab each (desktop, for those who may pay). */
  onPay?: () => void;
  onClearSelection: () => void;
}

function SelectAll({ checked, partial, onChange }: { checked: boolean; partial: boolean; onChange: (all: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial;
  }, [partial]);
  return (
    <input ref={ref} type="checkbox" className={styles.check} checked={checked} aria-label="Select all ready to submit" onChange={(e) => onChange(e.target.checked)} />
  );
}

export function ApplicantList(props: Props) {
  const { id, applicants, total, query, onQuery, stage, allStages, onAllStages, elsewhere, source, onSource, onClearAll, desktop: onDesktop, onAction, onSecondary, onChangeApplication, onCancelChange, onArchive, selected, onToggleSelected, onSelectAll, onSubmit, onGazettePages, makingPages, onMarkMade, onSelectMany, issues, onIssues, issueSizes, onApprovalPages, onMarkPrinted, daySizes, onPay, onClearSelection } = props;
  const can = useCan();
  const folders = useLinkedFolders();
  const allButton = useRef<HTMLButtonElement>(null);
  const searching = query.trim() !== "";
  // Selecting is a desktop action: Ready to submit for roles that may submit; Published (gazette pages,
  // spec 0013) for anyone who sees them.
  const mayPick = (a: ApplicantSummary) =>
    isSelectable(a) && (a.stage === "published" ? Boolean(onGazettePages) : a.stage === "approved" ? Boolean(onApprovalPages) : a.stage === "submitted" ? Boolean(onPay) && can("applicants.pay") : can("applicants.submit"));
  const readyShown = applicants.filter(mayPick);
  const desktop = onDesktop && readyShown.length > 0;
  const canSelect = desktop;
  const selectedCount = selected.size;
  const kind = selectionKind(selected, applicants);
  const forPages = kind === "published" || kind === "history";
  // Published and History are grouped by gazette issue, except while searching all stages (spec 0023).
  const issueTab = (stage === "published" || stage === "history") && !(allStages && searching) ? stage : undefined;
  // Approved is grouped by the day the approval was seen (spec 0027).
  const approvedTab = stage === "approved" && !(allStages && searching);
  const forApproval = kind === "approved";
  const chosen = applicants.filter((a) => selected.has(a.id));
  const nothing =
    stage === "history" ? "No gazette pages made yet." : stage === "published" && [...issueSizes.values()].some((s) => s.history > 0) ? "All gazette pages are made." : `Nothing in ${TAB_LABELS[stage]}.`;

  return (
    <section aria-labelledby={`${id}-title`} className={styles.section}>
      <div className={styles.toolbar}>
        <h2 id={`${id}-title`} className={styles.title}>
          Applicants <span className={styles.shown}>({applicants.length === total ? total : `${applicants.length} of ${total}`})</span>
        </h2>
        <input
          type="search"
          className={styles.search}
          placeholder={allStages ? "Search all stages" : `Search in ${TAB_LABELS[stage]}`}
          aria-label="Search name, Sr. No. or number"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <div role="group" aria-labelledby={`${id}-scope`} className={styles.scope}>
          <span id={`${id}-scope`} className={styles.scopeLabel}>
            Search in
          </span>
          <div className={styles.scopeSwitch}>
            <button type="button" className={styles.scopeOption} aria-pressed={!allStages} onClick={() => onAllStages(false)}>
              {TAB_LABELS[stage]} only
            </button>
            <button ref={allButton} type="button" className={styles.scopeOption} aria-pressed={allStages} onClick={() => onAllStages(true)}>
              All stages
            </button>
          </div>
        </div>
        <select className={styles.select} aria-label="Source" value={source ?? ""} onChange={(e) => onSource((e.target.value || undefined) as Source | undefined)}>
          <option value="">All sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <p className={styles.found} aria-live="polite">
        {searching && `${applicants.length} found in ${allStages ? "all stages" : TAB_LABELS[stage]}`}
      </p>

      {applicants.length === 0 && !searching && !source ? (
        <div className={styles.none}>
          <p>{nothing}</p>
        </div>
      ) : applicants.length === 0 ? (
        <div className={styles.none}>
          <p>No applicants match.</p>
          <Button onClick={onClearAll}>Clear search and filters</Button>
        </div>
      ) : issueTab ? (
        <GazetteIssues
          id={id}
          tab={issueTab}
          applicants={applicants}
          sizes={issueSizes}
          searching={searching}
          view={issues}
          onView={onIssues}
          selected={selected}
          onSelect={onDesktop && onGazettePages ? onSelectMany : undefined}
          onMake={onDesktop ? onGazettePages : undefined}
          onApprovalPage={onDesktop && onApprovalPages ? (a) => onApprovalPages([a]) : undefined}
          busy={makingPages}
          onAction={onAction}
          onArchive={onArchive}
        />
      ) : approvedTab ? (
        <ApprovalDays
          id={id}
          applicants={applicants}
          sizes={daySizes}
          searching={searching}
          view={issues}
          onView={onIssues}
          selected={selected}
          onSelect={onDesktop && onApprovalPages ? onSelectMany : undefined}
          onMake={onDesktop ? onApprovalPages : undefined}
          busy={makingPages}
          onAction={onAction}
          onArchive={onArchive}
        />
      ) : (
        <div className={styles.scroller}>
          <table id={id} className={styles.table} aria-label="Applicants">
            <thead>
              <tr>
                {desktop && (
                  <th scope="col" className={styles.checkCell}>
                    {canSelect && (
                      <SelectAll
                        checked={selectedCount > 0 && selectedCount === readyShown.length}
                        partial={selectedCount > 0 && selectedCount < readyShown.length}
                        onChange={onSelectAll}
                      />
                    )}
                  </th>
                )}
                <th scope="col">Sr. No.</th>
                <th scope="col">Old name / New name</th>
                <th scope="col">Stage</th>
                <th scope="col">Application ID</th>
                <th scope="col">Source</th>
                <th scope="col">Updated</th>
                <th scope="col">
                  <span className="visually-hidden">Next step</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {applicants.map((a) => {
                const action = nextAction(a);
                const selectable = mayPick(a);
                return (
                  <tr key={a.id} data-selected={selected.has(a.id) || undefined}>
                    {desktop && (
                      <td className={styles.checkCell}>
                        {selectable && (
                          <input
                            type="checkbox"
                            className={styles.check}
                            checked={selected.has(a.id)}
                            aria-label={`Select ${fullName(a.oldName)} ${a.stage === "published" ? "for gazette pages" : a.stage === "approved" ? "for approval pages" : a.stage === "submitted" ? "to pay" : "for submission"}`}
                            onChange={() => onToggleSelected(a)}
                          />
                        )}
                      </td>
                    )}
                    <td data-label="Sr. No." className={styles.serial}>
                      {a.serial !== undefined ? formatSerial(a.serial) : ""}
                    </td>
                    <td className={styles.nameCell}>
                      <a className={styles.nameLink} href={`#/applicants/${encodeURIComponent(a.id)}`}>
                        <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
                      </a>
                      <FiledAgainTag applicant={a} />
                      <FiledAgainLine applicant={a} />
                      {a.needsFix && <p className={styles.reason}>{a.needsFix.reason}</p>}
                      {a.stage === "ready_to_submit" && (
                        <DocumentsLine applicant={a} desktop={onDesktop}>
                          {onDesktop && folders?.has(a.id) && (
                            <Button variant="quiet" onClick={() => onAction("view_documents", a)}>
                              View documents
                            </Button>
                          )}
                          {onDesktop && folders && !folders.has(a.id) && can("applicants.edit", a) && (
                            <Button variant="quiet" onClick={() => onAction("link_folder", a)}>
                              Link here
                            </Button>
                          )}
                        </DocumentsLine>
                      )}
                      {a.stage === "preparing" && a.movedBack && <p className={styles.reason}>Moved back from Ready to submit. {a.movedBack.reason}</p>}
                      {a.stage === "paid" && dgpsLine(a) && <p className={styles.waiting}>{dgpsLine(a)}</p>}
                      {a.stage === "published" && a.gazette && <p className={styles.waiting}>{publishedLine(a.gazette)}</p>}
                      {gazetteOverdue(a) && <p className={styles.reason}>Not in the gazette 4 weeks after approval. Check with DGPS.</p>}
                    </td>
                    <td data-label="Stage">
                      <span className={styles.stage} data-stage={a.stage}>
                        {tabLabel(a)}
                      </span>
                      {a.updateOnPortal && <span className={styles.update}>Update on portal</span>}
                      {(a.stage === "approved" || a.stage === "published") && a.dgps?.registrationNumber && (
                        <CopyNumber className={styles.registration} value={a.dgps.registrationNumber} label="Registration number" />
                      )}
                    </td>
                    <td data-label="Application ID" className={styles.id}>
                      {a.applicationId ? <CopyNumber value={formatApplicationId(a.applicationId)} label="Application number" /> : <span className={styles.muted}>Not yet</span>}
                    </td>
                    <td data-label="Source" className={styles.meta}>
                      {SOURCE_LABELS[a.source]}
                    </td>
                    <td data-label="Updated" className={styles.meta}>
                      {updated.format(new Date(a.updatedAt))}
                    </td>
                    <td className={a.stage === "preparing" ? styles.checklistCell : styles.actions}>
                      {a.stage === "preparing" ? (
                        <PreparingChecklist applicant={a} desktop={onDesktop} onAction={onAction} />
                      ) : (selectable && desktop && a.stage === "ready_to_submit") || !can(permissionFor(action.kind), a) ? null : isAvailable(action.kind, onDesktop) ? (
                        <Button variant={a.stage === "needs_fix" ? "secondary" : "quiet"} onClick={() => onAction(action.kind, a)}>
                          {action.label}
                        </Button>
                      ) : (
                        <span className={styles.elsewhere}>In the desktop app</span>
                      )}
                      {(a.stage === "ready_to_submit" || a.stage === "needs_fix") &&
                        detailsEditable(a) &&
                        action.kind !== "edit_details" &&
                        action.kind !== "choose_village" &&
                        can("applicants.edit", a) && (
                          <Button variant="quiet" onClick={() => onAction("edit_details", a)}>
                            Edit
                          </Button>
                        )}
                      {/* Spec 0025: what's needed to file again after a DGPS rejection. */}
                      {rejectedByDgps(a) && onDesktop && can("applicants.edit", a) && (
                        <Button variant="quiet" onClick={() => onAction("relink_folder", a)}>
                          Link folder again
                        </Button>
                      )}
                      {rejectedByDgps(a) && onDesktop && folders?.has(a.id) && (
                        <Button variant="quiet" onClick={() => onAction("view_documents", a)}>
                          View documents
                        </Button>
                      )}
                      {onDesktop && onSecondary && a.stage === "needs_fix" && a.batchId && !rejectedByDgps(a) && (
                        <Button variant="quiet" onClick={() => onSecondary("what_happened", a)}>
                          What happened
                        </Button>
                      )}
                      {onChangeApplication && a.stage === "submitted" && a.applicationId && can("applicants.submit", a) && (
                        <Button variant="quiet" onClick={() => onChangeApplication(a)}>
                          Change
                        </Button>
                      )}
                      {onCancelChange && a.updateOnPortal && !a.updateOnPortal.edited && can("applicants.submit", a) && (
                        <Button variant="quiet" onClick={() => onCancelChange(a)}>
                          Cancel change
                        </Button>
                      )}
                      {(a.stage === "paid" || rejectedByDgps(a)) && a.applicationId && (
                        <Button variant="quiet" onClick={() => onAction("view_on_dgps", a)}>
                          View on DGPS
                        </Button>
                      )}
                      {onDesktop && onSecondary && a.stage === "submitted" && a.applicationId && can("applicants.submit", a) && (
                        <Button variant="quiet" onClick={() => onSecondary("open_on_portal", a)}>
                          Open on portal
                        </Button>
                      )}
                      {onArchive && can("applicants.archive", a) && (
                        <Button variant="quiet" onClick={() => onArchive(a)}>
                          Archive
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {elsewhere > 0 && (
        <div className={styles.elsewhereBar}>
          <Button
            onClick={() => {
              onAllStages(true);
              allButton.current?.focus();
            }}
          >
            {elsewhere} more in other stages. Show all
          </Button>
        </div>
      )}

      {desktop && selectedCount > 0 && (
        <div className={styles.submitBar} role="region" aria-label={forApproval ? "Selected for approval pages" : forPages ? "Selected for gazette pages" : kind === "submitted" ? "Selected to pay" : "Selected for submission"}>
          <span className={styles.selectedCount}>{selectedCount} selected</span>
          <Button variant="quiet" onClick={onClearSelection}>
            Clear
          </Button>
          {forApproval && onMarkPrinted && chosen.some((a) => a.approvalPage) && (
            <Button disabled={makingPages} onClick={() => onMarkPrinted(false)}>
              Mark as not printed
            </Button>
          )}
          {forApproval && onMarkPrinted && chosen.some((a) => !a.approvalPage) && (
            <Button disabled={makingPages} onClick={() => onMarkPrinted(true)}>
              Mark as printed
            </Button>
          )}
          {forPages && onMarkMade && (
            <Button disabled={makingPages} onClick={() => onMarkMade(kind === "published")}>
              {kind === "published" ? "Mark as made" : "Move to Published"}
            </Button>
          )}
          {forApproval ? (
            <Button variant="primary" disabled={makingPages} onClick={() => onApprovalPages?.(chosen)}>
              Approval pages ({selectedCount})
            </Button>
          ) : forPages ? (
            <Button variant="primary" disabled={makingPages} onClick={() => onGazettePages?.(applicants.filter((a) => selected.has(a.id)))}>
              {kind === "published" ? "Gazette pages" : "Make again"} ({selectedCount})
            </Button>
          ) : kind === "submitted" ? (
            <Button variant="primary" onClick={onPay}>
              Pay ({selectedCount})
            </Button>
          ) : (
            <Button variant="primary" onClick={onSubmit}>
              Submit to portal ({selectedCount})
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
