import { useEffect, useRef } from "react";
import type { ApplicantSummary } from "@bc/contracts";
import { formatApplicationId, formatSerial, fullName, gazetteIssues, nextAction, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { CopyNumber } from "../../../components/CopyNumber";
import { useCan } from "../../../access/SessionContext";
import { permissionFor } from "./actions";
import { shortDay } from "./dgpsText";
import { FiledAgainTag } from "./FiledAgain";
import { NamePair } from "./NamePair";
import type { IssuesView } from "./view";
import list from "./ApplicantList.module.css";
import styles from "./GazetteIssues.module.css";

/** History shows this many issues at first, and this many more each time. */
export const ISSUES_STEP = 10;
/** History opens the newest ones; the rest are a line each until opened. */
const OPEN_IN_HISTORY = 2;

interface Props {
  id: string;
  tab: "published" | "history";
  /** The tab's applicants, after search and filters. */
  applicants: ApplicantSummary[];
  /** How many of each issue are in this tab and in both, before search and source. */
  sizes: ReadonlyMap<string, { published: number; history: number }>;
  searching: boolean;
  view: IssuesView;
  onView: (view: IssuesView) => void;
  selected: ReadonlySet<string>;
  /** Desktop: tick applicants and make pages. Absent on the website. */
  onSelect?: ((ids: string[], on: boolean) => void) | undefined;
  onMake?: ((applicants: ApplicantSummary[]) => void) | undefined;
  /** Spec 0027, desktop: DGPS's approval page for one applicant, if it was published before being printed. */
  onApprovalPage?: ((applicant: ApplicantSummary) => void) | undefined;
  /** Pages are being made: one run at a time. */
  busy: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onArchive?: ((applicant: ApplicantSummary) => void) | undefined;
}

export function IssueTick({ label, some, all, onChange }: { label: string; some: boolean; all: boolean; onChange: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some && !all;
  }, [some, all]);
  return <input ref={ref} type="checkbox" className={list.check} checked={all} aria-label={label} onChange={(e) => onChange(e.target.checked)} />;
}

/** Published and History, one section per weekly gazette issue (spec 0023). */
export function GazetteIssues({ id, tab, applicants, sizes, searching, view, onView, selected, onSelect, onMake, onApprovalPage, busy, onAction, onArchive }: Props) {
  const can = useCan();
  const history = tab === "history";
  const issues = gazetteIssues(applicants);
  const shown = history && !searching ? issues.slice(0, view.shown) : issues;
  const more = issues.length - shown.length;

  return (
    <div id={id} className={styles.issues}>
      {shown.map((issue, index) => {
        const key = `${tab}:${issue.batch}`;
        const name = issue.batch ? `Gazette issue ${issue.batch}` : "Gazette issue not known";
        // A search opens every section with a match.
        const open = searching || (view.toggled.get(key) ?? (!history || index < OPEN_IN_HISTORY));
        const size = sizes.get(issue.batch) ?? { published: 0, history: 0 };
        const total = size.published + size.history;
        const here = size[tab];
        const ids = issue.applicants.map((a) => a.id);
        const ticked = ids.filter((x) => selected.has(x)).length;
        const titleId = `${id}-${issue.batch || "none"}`;
        return (
          <section key={key} aria-labelledby={titleId} className={styles.issue}>
            <div className={styles.head}>
              {onSelect && <IssueTick label={`Select everyone in ${name}`} some={ticked > 0} all={ticked === ids.length} onChange={(on) => onSelect(ids, on)} />}
              <h3 id={titleId} className={styles.title}>
                {searching ? (
                  name
                ) : (
                  <button type="button" className={styles.toggle} aria-expanded={open} onClick={() => onView({ ...view, toggled: new Map(view.toggled).set(key, !open) })}>
                    {name}
                  </button>
                )}
              </h3>
              <span className={styles.about}>
                {issue.seenAt && `Seen ${shortDay(issue.seenAt)} · `}
                {here === total ? `${total} ${total === 1 ? "applicant" : "applicants"}` : `${here} of ${total} ${history ? "made" : "left"}`}
              </span>
              {onMake && (
                <Button className={styles.make} disabled={busy} aria-label={`${history ? "Make again" : "Gazette pages"} (${ids.length}), ${name}`} onClick={() => onMake(issue.applicants)}>
                  {history ? "Make again" : "Gazette pages"} ({ids.length})
                </Button>
              )}
            </div>
            {open && (
              <div className={styles.scroller}>
                <table className={`${list.table} ${styles.table}`} aria-labelledby={titleId}>
                  <thead>
                    <tr>
                      {onSelect && (
                        <th scope="col" className={list.checkCell}>
                          <span className="visually-hidden">Select</span>
                        </th>
                      )}
                      <th scope="col">Sr. No.</th>
                      <th scope="col">Old name / New name</th>
                      <th scope="col">Registration no.</th>
                      <th scope="col">Application ID</th>
                      {history && <th scope="col">Pages made</th>}
                      <th scope="col">
                        <span className="visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {issue.applicants.map((a) => {
                      const action = nextAction(a);
                      return (
                        <tr key={a.id} data-selected={selected.has(a.id) || undefined}>
                          {onSelect && (
                            <td className={list.checkCell}>
                              <input
                                type="checkbox"
                                className={list.check}
                                checked={selected.has(a.id)}
                                aria-label={`Select ${fullName(a.oldName)} for gazette pages`}
                                onChange={(e) => onSelect([a.id], e.target.checked)}
                              />
                            </td>
                          )}
                          <td data-label="Sr. No." className={styles.serial}>{a.serial !== undefined ? formatSerial(a.serial) : ""}</td>
                          <td className={list.nameCell}>
                            <a className={list.nameLink} href={`#/applicants/${encodeURIComponent(a.id)}`}>
                              <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
                            </a>
                            <FiledAgainTag applicant={a} />
                          </td>
                          <td data-label="Registration no." className={list.id}>
                            {a.dgps?.registrationNumber && <CopyNumber value={a.dgps.registrationNumber} label="Registration number" />}
                          </td>
                          <td data-label="Application ID" className={list.id}>
                            {a.applicationId && <CopyNumber value={formatApplicationId(a.applicationId)} label="Application number" />}
                          </td>
                          {history && (
                            <td data-label="Pages made" className={list.meta}>
                              {a.gazettePages && shortDay(a.gazettePages.at)}
                            </td>
                          )}
                          <td className={styles.actions}>
                            {can(permissionFor(action.kind), a) && (
                              <Button variant="quiet" onClick={() => onAction(action.kind, a)}>
                                {action.label}
                              </Button>
                            )}
                            {onApprovalPage && a.applicationId && a.dgps?.registrationNumber && (
                              <Button variant="quiet" disabled={busy} onClick={() => onApprovalPage(a)}>
                                Approval page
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
          </section>
        );
      })}
      {more > 0 && (
        <div>
          <Button onClick={() => onView({ ...view, shown: view.shown + ISSUES_STEP })}>
            Show more ({more} older {more === 1 ? "issue" : "issues"})
          </Button>
        </div>
      )}
    </div>
  );
}
