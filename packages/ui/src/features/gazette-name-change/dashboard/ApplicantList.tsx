import { SOURCES, type ApplicantSummary, type Source, type Stage } from "@bc/contracts";
import { formatApplicationId, fullName, nextAction, STAGE_LABELS, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { NamePair } from "./NamePair";
import { isAvailable } from "./actions";
import styles from "./ApplicantList.module.css";

export const SOURCE_LABELS: Record<Source, string> = {
  generated_form: "Generated form",
  handwritten_form: "Handwritten form",
  agent_typed_form: "Agent typed form",
};

const updated = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

interface Props {
  applicants: ApplicantSummary[];
  total: number;
  query: string;
  onQuery: (query: string) => void;
  stage: Stage | undefined;
  onClearStage: () => void;
  source: Source | undefined;
  onSource: (source: Source | undefined) => void;
  onClearAll: () => void;
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
  onToggleApproved: (applicant: ApplicantSummary, approved: boolean) => void;
  pendingIds: ReadonlySet<string>;
}

export function ApplicantList(props: Props) {
  const { applicants, total, query, onQuery, stage, onClearStage, source, onSource, onClearAll, desktop, onAction, onToggleApproved, pendingIds } = props;

  return (
    <section aria-labelledby="applicants-title" className={styles.section}>
      <div className={styles.toolbar}>
        <h2 id="applicants-title" className={styles.title}>
          Applicants <span className={styles.shown}>{applicants.length === total ? total : `${applicants.length} of ${total}`}</span>
        </h2>
        <input
          type="search"
          className={styles.search}
          placeholder="Search name or application ID"
          aria-label="Search name or application ID"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <select
          className={styles.select}
          aria-label="Source"
          value={source ?? ""}
          onChange={(e) => onSource((e.target.value || undefined) as Source | undefined)}
        >
          <option value="">All sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </select>
        {stage && (
          <Button variant="quiet" onClick={onClearStage} aria-label={`Clear stage filter: ${STAGE_LABELS[stage]}`}>
            {STAGE_LABELS[stage]} ✕
          </Button>
        )}
      </div>

      {applicants.length === 0 ? (
        <div className={styles.none}>
          <p>No applicants match.</p>
          <Button onClick={onClearAll}>Clear search and filters</Button>
        </div>
      ) : (
        <div className={styles.scroller}>
          <table className={styles.table} aria-label="Applicants">
            <thead>
              <tr>
                <th scope="col">Old name / new name</th>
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
                const approvable = a.stage === "submitted" || a.stage === "approved";
                return (
                  <tr key={a.id}>
                    <td className={styles.nameCell}>
                      <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
                    </td>
                    <td data-label="Stage">
                      <span className={styles.stage} data-stage={a.stage}>
                        {STAGE_LABELS[a.stage]}
                      </span>
                    </td>
                    <td data-label="Application ID" className={styles.id}>{a.applicationId ? formatApplicationId(a.applicationId) : <span className={styles.muted}>Not yet</span>}</td>
                    <td data-label="Source" className={styles.meta}>{SOURCE_LABELS[a.source]}</td>
                    <td data-label="Updated" className={styles.meta}>{updated.format(new Date(a.updatedAt))}</td>
                    <td className={styles.actions}>
                      {approvable && (
                        <label className={styles.approve}>
                          <input
                            type="checkbox"
                            checked={a.stage === "approved"}
                            disabled={pendingIds.has(a.id)}
                            aria-label={`Approve ${fullName(a.oldName)}`}
                            onChange={(e) => onToggleApproved(a, e.target.checked)}
                          />
                          <span aria-hidden="true">{a.stage === "approved" ? "Approved" : "Approve"}</span>
                        </label>
                      )}
                      {isAvailable(action.kind, desktop) ? (
                        <Button variant={a.stage === "needs_fix" ? "secondary" : "quiet"} onClick={() => onAction(action.kind, a)}>
                          {action.label}
                        </Button>
                      ) : (
                        <span className={styles.elsewhere}>In the desktop app</span>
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
}
