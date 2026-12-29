import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ApiConflictError, ApiForbiddenError, ApiSignInRequired, ApiValidationError, type ApiClient } from "@bc/api-client";
import { SOURCES, type Applicant, type ApplicantDetails, type ApplicantSummary, type PersonName, type Source } from "@bc/contracts";
import {
  ADDRESS_MAX,
  REASON_MAX,
  detailsEditable,
  findDuplicate,
  formatApplicationId,
  formatSerial,
  formFingerprint,
  formNoLongerMatches,
  fullName,
  isFinishedReason,
  isValid,
  rejectedByDgps,
  tabLabel,
  suggestReasons,
  validateDetails,
  type DetailField,
} from "@bc/core";
import { Button } from "../../../components/Button";
import { SuggestInput, type Suggestions } from "../../../components/SuggestInput";
import { useCan, useSession } from "../../../access/SessionContext";
import { LocationPicker, type LocationSource } from "./LocationPicker";
import { FormReady } from "./FormReady";
import { ArchiveDialog } from "../dashboard/ArchiveDialog";
import { CopyNumber } from "../../../components/CopyNumber";
import { EarlierApplications } from "./EarlierApplications";
import { dgpsLine, shortDay, whenChecked } from "../dashboard/dgpsText";
import styles from "./ApplicantPage.module.css";

export interface ApplicantPageProps {
  api: ApiClient;
  /** Edit this applicant; omit for a new one. */
  applicantId?: string;
  locations: LocationSource;
  /** The official template PDF (NameChangeAppFormEng.pdf). */
  loadTemplate: () => Promise<Uint8Array>;
  /** Asks before discarding typed changes. Defaults to the browser's confirm dialog. */
  confirmDiscard?: () => boolean;
  /** Saved (and, if asked, form generated): return to the dashboard with this message. */
  onDone: (applicant: Applicant, message: string) => void;
  onCancel: () => void;
  /** Spec 0012: DGPS's status page for this application. */
  onViewOnDgps?: (applicant: Applicant) => void;
  /** Desktop, spec 0025: opens the receipt of an earlier application; resolves to a problem to show, if any. */
  onReceipt?: (applicantId: string, applicationId: string) => Promise<string | undefined>;
}

const SOURCE_LABELS: Record<Source, string> = {
  generated_form: "Generate it here",
  handwritten_form: "Handwritten form",
  agent_typed_form: "Agent typed form",
};

const NAME_PARTS: Array<{ part: keyof PersonName; label: string }> = [
  { part: "first", label: "Name" },
  { part: "middle", label: "Father's or husband's name" },
  { part: "last", label: "Surname" },
];

/** Spec 0017. */
const REASON_SUGGESTIONS: Suggestions = { suggest: suggestReasons, isFinished: isFinishedReason };

const blank = (): ApplicantDetails => ({
  source: "generated_form",
  oldName: { first: "", middle: "", last: "" },
  newName: { first: "", middle: "", last: "" },
  reason: "",
  address: "",
  pincode: "",
  formMobile: "",
  minor: false,
  location: {},
});

type Loaded = { details: ApplicantDetails; applicant?: Applicant; existing: ApplicantSummary[] };
type Ready = { applicant: Applicant; bytes: Uint8Array; fileName: string };

const changedAt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

const nameOf = (a: Applicant) => fullName(a.newName) || fullName(a.oldName) || "the applicant";

export function ApplicantPage({ api, applicantId, locations, loadTemplate, confirmDiscard = () => window.confirm("Discard your changes?"), onDone, onCancel, onViewOnDgps, onReceipt }: ApplicantPageProps) {
  const [loaded, setLoaded] = useState<Loaded | "loading" | "error">("loading");
  const [details, setDetails] = useState<ApplicantDetails>(blank());
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  const [fieldOverrides, setFieldOverrides] = useState<Partial<Record<DetailField, string>>>({});
  const [savedId, setSavedId] = useState<string | undefined>(applicantId);
  /** The version this edit started from (spec 0003): saving over a newer one is refused. */
  const [version, setVersion] = useState<number | undefined>();
  const can = useCan();
  const session = useSession();
  const [ready, setReady] = useState<Ready | undefined>();
  // Spec 0011.
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const existing = await api.listApplicants();
        if (applicantId) {
          const applicant = await api.getApplicant(applicantId);
          const d = { ...applicant.details, oldName: { middle: "", ...applicant.details.oldName }, newName: { middle: "", ...applicant.details.newName } };
          if (live) {
            setLoaded({ details: d, applicant, existing });
            setDetails(d);
            setVersion(applicant.version);
            // A saved applicant's problems should show straight away, not wait for a click.
            setSubmitted(true);
          }
        } else {
          const d = blank();
          if (live) {
            setLoaded({ details: d, existing });
            setDetails(d);
          }
        }
      } catch {
        if (live) setLoaded("error");
      }
    })();
    return () => {
      live = false;
    };
  }, [api, applicantId]);

  const check = useMemo(() => validateDetails(details), [details]);
  const errorFor = (field: DetailField) => fieldOverrides[field] ?? (touched.has(field) || submitted ? check.errors[field] : undefined);

  const update = (change: Partial<ApplicantDetails>, fields: DetailField[] = []) => {
    setDetails((d) => ({ ...d, ...change }));
    if (fields.length) {
      setFieldOverrides((o) => {
        const next = { ...o };
        for (const f of fields) delete next[f];
        return next;
      });
    }
  };
  const touch = (field: string) => setTouched((t) => new Set(t).add(field));

  if (loaded === "loading") return <main className={styles.page}><p className={styles.muted}>Loading…</p></main>;
  if (loaded === "error") {
    return (
      <main className={styles.page}>
        <p role="alert">Can't reach the server. Check the connection and try again.</p>
        <Button onClick={onCancel}>Back to dashboard</Button>
      </main>
    );
  }

  const editing = Boolean(loaded.applicant);
  // Spec 0009: read-only once the portal has the application.
  const locked = loaded.applicant !== undefined && !detailsEditable(loaded.applicant);
  const mayEdit = !locked && (loaded.applicant ? can("applicants.edit", loaded.applicant) : can("applicants.create"));
  const dirty = JSON.stringify(details) !== JSON.stringify(loaded.details);
  const duplicate = findDuplicate(details, loaded.existing, savedId);
  const formStale = loaded.applicant && details.source === "generated_form" && formNoLongerMatches(loaded.applicant, details);

  const cancel = () => {
    if (!dirty || confirmDiscard()) onCancel();
  };

  const save = async (generate: boolean, afterSignIn = false): Promise<void> => {
    setSubmitted(true);
    setProblem(undefined);
    if (!isValid(check)) return;
    setSaving(true);
    try {
      const applicant = savedId && version !== undefined ? await api.updateApplicant(savedId, details, version) : await api.createApplicant(details);
      setSavedId(applicant.id);
      setVersion(applicant.version);
      if (!generate) {
        const missing = validateDetails(applicant.details).missing.length;
        onDone(applicant, `Saved ${nameOf(applicant)}.${missing ? ` ${missing} ${missing === 1 ? "detail" : "details"} still missing.` : ""}`);
        return;
      }
      // Loaded on demand: the PDF library is only needed when a form is generated.
      const { renderForm } = await import("@bc/core/form");
      const result = await renderForm(await loadTemplate(), applicant.details);
      if (!result.ok) {
        setFieldOverrides(result.errors);
        setProblem("Saved, but the form can't be generated yet. Shorten the highlighted field.");
        return;
      }
      const marked = await api.markFormGenerated(applicant.id, formFingerprint(applicant.details));
      setVersion(marked.version);
      setReady({ applicant: marked, bytes: result.bytes, fileName: result.fileName });
    } catch (e) {
      // The sign-in ended: sign in again over the page, then save what was typed.
      if (e instanceof ApiSignInRequired && session && !afterSignIn) {
        setSaving(false);
        await session.reauthenticate();
        return save(generate, true);
      }
      if (e instanceof ApiValidationError) setFieldOverrides(e.errors as Partial<Record<DetailField, string>>);
      // Conflicts and refusals carry their own message; anything else is a connection problem.
      setProblem(e instanceof ApiConflictError || e instanceof ApiForbiddenError ? e.message : "Couldn't save. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (ready) {
    return (
      <main className={styles.page}>
        <FormReady
          title={`Form ready for ${nameOf(ready.applicant)}`}
          bytes={ready.bytes}
          fileName={ready.fileName}
          onBack={() => onDone(ready.applicant, `Form generated for ${nameOf(ready.applicant)}.`)}
        />
      </main>
    );
  }

  const nameRow = (who: "oldName" | "newName", title: string) => (
    <fieldset className={styles.nameRow}>
      <legend className={styles.rowLabel}>{title}</legend>
      {NAME_PARTS.map(({ part, label }) => {
        const field = `${who}.${part}` as DetailField;
        return (
          <TextField
            key={part}
            label={label}
            accessibleLabel={`${title}: ${label}`}
            value={details[who][part] ?? ""}
            error={errorFor(field)}
            onChange={(v) => update({ [who]: { ...details[who], [part]: v.toUpperCase() } }, [field])}
            onBlur={() => touch(field)}
          />
        );
      })}
    </fieldset>
  );

  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <Button variant="quiet" onClick={cancel} className={styles.back}>
          ← Dashboard
        </Button>
        <h1 className={styles.title}>{locked ? "Applicant" : editing ? "Edit applicant" : "New applicant"}</h1>
        {loaded.applicant && (
          <p className={styles.muted}>
            {loaded.applicant.serial !== undefined && (
              <>
                <span className={styles.serial}>{formatSerial(loaded.applicant.serial)}</span>
                <br />
              </>
            )}
            Stage: {tabLabel(loaded.applicant)}
            <br />
            {loaded.applicant.applicationId && (
              <>
                Application number: <CopyNumber value={formatApplicationId(loaded.applicant.applicationId)} label="Application number" />
                <br />
              </>
            )}
            Last changed by {loaded.applicant.updatedBy.name}, {changedAt.format(new Date(loaded.applicant.updatedAt))}
          </p>
        )}
        {loaded.applicant && !loaded.applicant.archived && can("applicants.archive", loaded.applicant) && (
          <Button variant="quiet" className={styles.archive} onClick={() => setArchiving(true)}>
            Archive
          </Button>
        )}
      </div>

      {loaded.applicant?.archived ? (
        <div className={styles.lockedNote} role="note">
          <p className={styles.archivedText}>
            Archived by {loaded.applicant.archived.by.name}, {changedAt.format(new Date(loaded.applicant.archived.at))}
            {loaded.applicant.archived.reason ? `: ${loaded.applicant.archived.reason}` : ""}. It's read-only until an Owner restores it.
          </p>
          {can("applicants.restore", loaded.applicant) && (
            <Button
              variant="secondary"
              onClick={() => {
                const a = loaded.applicant!;
                api.restoreApplicant(a.id).then(
                  (restored) => onDone(restored, `${nameOf(restored)} is restored, in ${tabLabel(restored)}.`),
                  (e: unknown) => setProblem(e instanceof Error ? e.message : "Couldn't restore it. Try again."),
                );
              }}
            >
              Restore
            </Button>
          )}
        </div>
      ) : locked && (
        <p className={styles.lockedNote} role="note">
          {loaded.applicant!.portal?.applicationId
            ? `Created on the portal as ${formatApplicationId(loaded.applicant!.portal.applicationId)}. The app doesn't change details on the portal, so they're read-only here. Use Open on portal to see it there.`
            : "This application may already be on the portal, so its details are read-only until you check the portal."}
        </p>
      )}
      {loaded.applicant && (loaded.applicant.dgps || loaded.applicant.stage === "paid") && (
        <div className={styles.dgpsNote} role="note">
          <p className={styles.archivedText}>
            {dgpsSentence(loaded.applicant)}
            {loaded.applicant.dgps?.registrationNumber && (
              <>
                {" "}Registration number: <CopyNumber value={loaded.applicant.dgps.registrationNumber} label="Registration number" />
              </>
            )}
          </p>
          {onViewOnDgps && loaded.applicant.applicationId && (
            <Button variant="secondary" onClick={() => onViewOnDgps(loaded.applicant!)}>
              View on DGPS
            </Button>
          )}
        </div>
      )}
      {loaded.applicant && rejectedByDgps(loaded.applicant) && !loaded.applicant.archived && (
        <p className={styles.lockedNote} role="note">
          Changes here are for the new application. When the details and documents are right, press File again on the dashboard.
        </p>
      )}
      {loaded.applicant?.earlier && (
        <EarlierApplications
          applicant={loaded.applicant}
          onViewOnDgps={onViewOnDgps ? (e) => onViewOnDgps({ ...loaded.applicant!, applicationId: e.applicationId }) : undefined}
          onReceipt={onReceipt ? (e) => onReceipt(loaded.applicant!.id, e.applicationId) : undefined}
        />
      )}
      {archiving && loaded.applicant && (
        <ArchiveDialog
          api={api}
          applicant={{ id: loaded.applicant.id, newName: loaded.applicant.newName, stage: loaded.applicant.stage, ...(loaded.applicant.applicationId ? { applicationId: loaded.applicant.applicationId } : {}) }}
          onCancel={() => setArchiving(false)}
          onArchived={(a) => onDone(a, `${nameOf(a)} is archived.${can("applicants.restore", a) ? " Restore it from Archived." : " An Owner can restore it."}`)}
        />
      )}
      <form
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked) void save(false);
        }}
      >
        <fieldset className={styles.fields} disabled={locked}>
        <fieldset className={styles.sources}>
          <legend className={styles.rowLabel}>Where the form came from</legend>
          {SOURCES.map((source) => (
            <label key={source} className={styles.choice}>
              <input type="radio" name="source" checked={details.source === source} onChange={() => update({ source })} />
              {SOURCE_LABELS[source]}
            </label>
          ))}
        </fieldset>

        <section className={styles.group} aria-label="Names">
          {nameRow("oldName", "Old name")}
          {nameRow("newName", "New name")}
          {duplicate && (
            <p className={styles.warning} role="status">
              An applicant with the same old and new name already exists ({fullName(duplicate.newName)}, {tabLabel(duplicate)}). Save anyway if this is a
              different person.
            </p>
          )}
        </section>

        <section className={styles.group} aria-label="Details">
          <TextField
            label="Reason for change of name"
            value={details.reason}
            counter={`${details.reason.trimEnd().length} / ${REASON_MAX}`}
            error={errorFor("reason")}
            onChange={(v) => update({ reason: v.toUpperCase() }, ["reason"])}
            onBlur={() => touch("reason")}
            suggestions={REASON_SUGGESTIONS}
          />
          <TextField
            label="Address"
            value={details.address}
            counter={`${details.address.length} / ${ADDRESS_MAX}`}
            error={errorFor("address")}
            onChange={(v) => update({ address: v.toUpperCase() }, ["address"])}
            onBlur={() => touch("address")}
          />
          <div className={styles.pair}>
            <TextField label="Pincode" inputMode="numeric" value={details.pincode} error={errorFor("pincode")} onChange={(v) => update({ pincode: v }, ["pincode"])} onBlur={() => touch("pincode")} />
            <TextField
              label="Mobile number printed on the form (optional)"
              inputMode="numeric"
              value={details.formMobile}
              hint="Leave empty to print none. The portal uses the account's own number."
              error={errorFor("formMobile")}
              onChange={(v) => update({ formMobile: v }, ["formMobile"])}
              onBlur={() => touch("formMobile")}
            />
          </div>
          <label className={styles.choice}>
            <input type="checkbox" checked={details.minor} onChange={(e) => update({ minor: e.target.checked })} />
            Applicant is a minor
          </label>
        </section>

        <section className={styles.group} aria-labelledby="location-title">
          <h2 id="location-title" className={styles.rowLabel}>
            Location on the portal <span className={styles.muted}>(optional now, needed before submitting)</span>
          </h2>
          <LocationPicker source={locations} value={details.location} onChange={(location) => update({ location })} />
        </section>

        {formStale && <p className={styles.warning}>The printed form no longer matches. Generate it again and get it signed again.</p>}
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}

        </fieldset>

        <div className={styles.buttons}>
          <Button variant="quiet" onClick={cancel}>
            {locked ? "Back to dashboard" : "Cancel"}
          </Button>
          {mayEdit && (
            <Button type="submit" variant={details.source === "generated_form" ? "secondary" : "primary"} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          )}
          {mayEdit && details.source === "generated_form" && can("applicants.generateForm", loaded.applicant) && (
            <Button variant="primary" disabled={saving} onClick={() => void save(true)}>
              Save and generate form
            </Button>
          )}
        </div>
      </form>
    </main>
  );
}

interface TextFieldProps {
  label: string;
  /** Overrides the visible label for screen readers, e.g. "Old name: Surname". */
  accessibleLabel?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string | undefined;
  hint?: ReactNode;
  counter?: string;
  inputMode?: "numeric" | "text";
  /** Offers these in a list while typing. */
  suggestions?: Suggestions;
}

function TextField({ label, accessibleLabel, value, onChange, onBlur, error, hint, counter, inputMode, suggestions }: TextFieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : undefined, !error && hint ? `${id}-hint` : undefined].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    value,
    onBlur,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    ...(accessibleLabel ? { "aria-label": accessibleLabel } : {}),
    className: styles.input,
  };
  return (
    <div className={styles.field} data-invalid={error ? true : undefined}>
      <div className={styles.labelRow}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        {counter && (
          <span className={styles.counter} aria-hidden="true">
            {counter}
          </span>
        )}
      </div>
      {suggestions ? (
        <SuggestInput {...common} listLabel={`Suggestions: ${label}`} suggestions={suggestions} onChange={onChange} />
      ) : (
        <input {...common} type="text" inputMode={inputMode} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      )}
      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** Spec 0012: DGPS's decision in a sentence. */
function dgpsSentence(a: Applicant): string {
  const d = a.dgps;
  if (a.stage === "published" && a.gazette) return `In the gazette: issue ${a.gazette.batch}. ${a.gazettePages ? `Pages made ${shortDay(a.gazettePages.at)}. Make them again from the History tab in the desktop app.` : "Make its pages from the Published tab in the desktop app."}`;
  if (d?.outcome === "approved") return `Approved by DGPS, checked ${whenChecked(d.checkedAt)}. Next: the gazette.`;
  if (d?.outcome === "rejected") return `Rejected by DGPS, checked ${whenChecked(d.checkedAt)}: ${d.message ?? "no reason given"}`;
  return dgpsLine(a) ?? "Waiting for DGPS's decision. The desktop app checks once a day.";
}
