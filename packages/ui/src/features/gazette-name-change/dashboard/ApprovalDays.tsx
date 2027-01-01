import type { ApplicantSummary } from "@bc/contracts";
import { approvalDays, formatApplicationId, formatSerial, fullName, nextAction, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { CopyNumber } from "../../../components/CopyNumber";
import { useCan } from "../../../access/SessionContext";
import { permissionFor } from "./actions";
import { gazetteOverdue, shortDay } from "./dgpsText";
import { FiledAgainTag } from "./FiledAgain";
import { IssueTick } from "./GazetteIssues";
import { NamePair } from "./NamePair";
import type { IssuesView } from "./view";
import list from "./ApplicantList.module.css";
import styles from "./GazetteIssues.module.css";

interface Props {
  id: string;
  /** The Approved tab's applicants, after search and filters. */
  applicants: ApplicantSummary[];
  /** How many approvals were seen each day and how many aren't printed, before search and source. */
  sizes: ReadonlyMap<string, { total: number; left: number }>;
  searching: boolean;
  view: IssuesView;
  onView: (view: IssuesView) => void;
  selected: ReadonlySet<string>;
  /** Desktop: tick applicants and make pages. Absent on the website. */
  onSelect?: ((ids: string[], on: boolean) => void) | undefined;
  onMake?: ((applicants: ApplicantSummary[]) => void) | undefined;
  /** Pages are being made: one run at a time. */
  busy: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onArchive?: ((applicant: ApplicantSummary) => void) | undefined;
}

/** Approved, one section per day the approvals were seen (spec 0027). */
export function ApprovalDays({ id, applicants, sizes, searching, view, onView, selected, onSelect, onMake, busy, onAction, onArchive }: Props) {
  const can = useCan();
  return (
    <div id={id} className={styles.issues}>
      {approvalDays(applicants).map((day) => {
        const key = `approved:${day.day}`;
        const name = day.seenAt ? `Approval seen ${shortDay(day.seenAt)}` : "Approval date not known";
        const size = sizes.get(day.day) ?? { total: day.applicants.length, left: day.left };
        // Days still to print are open; a search opens every day with a match.
        const open = searching || (view.toggled.get(key) ?? size.left > 0);
        const ids = day.applicants.map((a) => a.id);
        const ticked = ids.filter((x) => selected.has(x)).length;
        const titleId = `${id}-${day.day || "none"}`;
        // The button takes those not printed yet; once all are, everyone again.
        const again = day.left === 0;
        const toMake = again ? day.applicants : day.applicants.filter((a) => !a.approvalPage);
        const make = again ? "Print again" : "Approval pages";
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
                {size.total} {size.total === 1 ? "applicant" : "applicants"} · {size.left ? `${size.left} left` : "all printed"}
              </span>
              {onMake && (
                <Button className={styles.make} disabled={busy} aria-label={`${make} (${toMake.length}), ${name}`} onClick={() => onMake(toMake)}>
                  {make} ({toMake.length})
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
                      <th scope="col">Approval page</th>
                      <th scope="col">
                        <span className="visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {day.applicants.map((a) => {
                      const action = nextAction(a);
                      return (
                        <tr key={a.id} data-selected={selected.has(a.id) || undefined}>
                          {onSelect && (
                            <td className={list.checkCell}>
                              <input
                                type="checkbox"
                                className={list.check}
                                checked={selected.has(a.id)}
                                aria-label={`Select ${fullName(a.oldName)} for approval pages`}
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
                            {gazetteOverdue(a) && <p className={list.reason}>Not in the gazette 4 weeks after approval. Check with DGPS.</p>}
                          </td>
                          <td data-label="Registration no." className={list.id}>
                            {a.dgps?.registrationNumber && <CopyNumber value={a.dgps.registrationNumber} label="Registration number" />}
                          </td>
                          <td data-label="Application ID" className={list.id}>
                            {a.applicationId && <CopyNumber value={formatApplicationId(a.applicationId)} label="Application number" />}
                          </td>
                          <td data-label="Approval page" className={list.meta}>
                            {a.approvalPage ? `Printed ${shortDay(a.approvalPage.at)}` : "Not printed"}
                          </td>
                          <td className={styles.actions}>
                            {can(permissionFor(action.kind), a) && (
                              <Button variant="quiet" onClick={() => onAction(action.kind, a)}>
                                {action.label}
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
    </div>
  );
}
