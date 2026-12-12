import { useEffect, useId, useState } from "react";
import { PORTAL_GENDERS, SALUTATIONS, type PortalAccountInput, type PortalGender, type Salutation } from "@bc/contracts";
import { ApiValidationError, type ApiClient } from "@bc/api-client";
import { portalAccountProblems } from "@bc/core";
import { Button } from "../components/Button";
import { useCan } from "../access/SessionContext";
import styles from "./SettingsPage.module.css";
import { AboutApp } from "../app/updates/AboutApp";
import type { UpdatesView } from "../app/updates/useUpdates";

export interface SettingsPageProps {
  api: ApiClient;
  /** Desktop only: Refresh lists from the portal, with progress. */
  refreshLists?: (onProgress: (done: number, total: number) => void) => Promise<void>;
  /** Desktop only: version and updates (spec 0007). */
  updates?: UpdatesView;
}

const SALUTATION_LABELS: Record<Salutation, string> = { MR: "Mr.", MRS: "Mrs", MS: "Ms", SHRI: "Shri", SHRIMATI: "Shrimati", KUMAR: "Kumar", KUMARI: "Kumari" };
const GENDER_LABELS: Record<PortalGender, string> = { M: "Male", F: "Female", T: "Transgender" };
const EMPTY: PortalAccountInput = { username: "", salutation: "MR", dateOfBirth: "", gender: "M", email: "" };

type Load = { status: "loading" } | { status: "error" } | { status: "ready" };

/**
 * Settings (spec 0005). Portal account: the account holder's details the portal needs on every
 * application (the applicant on the portal is always the account holder). Only an Owner changes them.
 */
export function SettingsPage({ api, refreshLists, updates }: SettingsPageProps) {
  const can = useCan();
  const editable = can("settings.manage");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [values, setValues] = useState<PortalAccountInput>(EMPTY);
  const [saved, setSaved] = useState<PortalAccountInput | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState<{ done: number; total: number } | "done" | string | undefined>();
  const ids = { username: useId(), salutation: useId(), dob: useId(), gender: useId(), email: useId() };

  useEffect(() => {
    let live = true;
    api.getPortalAccount().then(
      (a) => {
        if (!live) return;
        if (a) {
          const input = { username: a.username, salutation: a.salutation, dateOfBirth: a.dateOfBirth, gender: a.gender, email: a.email };
          setValues(input);
          setSaved(input);
        }
        setLoad({ status: "ready" });
      },
      () => live && setLoad({ status: "error" }),
    );
    return () => {
      live = false;
    };
  }, [api]);

  const set = <K extends keyof PortalAccountInput>(key: K, value: PortalAccountInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setMessage(undefined);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  const save = async () => {
    const found = portalAccountProblems(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setProblem(undefined);
    try {
      const a = await api.savePortalAccount(values);
      const input = { username: a.username, salutation: a.salutation, dateOfBirth: a.dateOfBirth, gender: a.gender, email: a.email };
      setValues(input);
      setSaved(input);
      setMessage("Saved. Every new application uses these details.");
    } catch (e) {
      if (e instanceof ApiValidationError) setErrors(e.errors);
      else setProblem("Couldn't save. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const changed = JSON.stringify(values) !== JSON.stringify(saved ?? EMPTY);
  const error = (key: string) => (errors[key] ? <span className={styles.error}>{errors[key]}</span> : null);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Settings</h1>

      <section className={styles.section} aria-labelledby="portal-account">
        <h2 id="portal-account" className={styles.heading}>
          Portal account
        </h2>
        <p className={styles.intro}>
          On the portal, the applicant is always the account holder. These details go on every application; the name and mobile
          come from the Aaple Sarkar login itself. The password is never saved: you type it when you log in.
        </p>
        {load.status === "loading" && <p className={styles.muted}>Loading…</p>}
        {load.status === "error" && <p className={styles.problem}>Can't reach the server. Check the connection and try again.</p>}
        {load.status === "ready" && (
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className={styles.field}>
              <label htmlFor={ids.username}>Aaple Sarkar username</label>
              <input id={ids.username} className={styles.input} value={values.username} disabled={!editable} autoComplete="off" onChange={(e) => set("username", e.target.value)} />
              <span className={styles.hint}>Needed to reopen a saved application on the portal.</span>
              {error("username")}
            </div>
            <div className={styles.row}>
              <div className={styles.field}>
                <label htmlFor={ids.salutation}>Salutation</label>
                <select id={ids.salutation} className={styles.input} value={values.salutation} disabled={!editable} onChange={(e) => set("salutation", e.target.value as Salutation)}>
                  {SALUTATIONS.map((s) => (
                    <option key={s} value={s}>
                      {SALUTATION_LABELS[s]}
                    </option>
                  ))}
                </select>
                {error("salutation")}
              </div>
              <div className={styles.field}>
                <label htmlFor={ids.gender}>Gender</label>
                <select id={ids.gender} className={styles.input} value={values.gender} disabled={!editable} onChange={(e) => set("gender", e.target.value as PortalGender)}>
                  {PORTAL_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {GENDER_LABELS[g]}
                    </option>
                  ))}
                </select>
                {error("gender")}
              </div>
              <div className={styles.field}>
                <label htmlFor={ids.dob}>Date of birth</label>
                <input id={ids.dob} className={styles.input} value={values.dateOfBirth} disabled={!editable} placeholder="dd/mm/yyyy" inputMode="numeric" onChange={(e) => set("dateOfBirth", e.target.value)} />
                {error("dateOfBirth")}
              </div>
            </div>
            <div className={styles.field}>
              <label htmlFor={ids.email}>Email</label>
              <input id={ids.email} className={styles.input} type="email" value={values.email} disabled={!editable} onChange={(e) => set("email", e.target.value)} />
              {error("email")}
            </div>
            {message && (
              <p className={styles.saved} role="status">
                {message}
              </p>
            )}
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            {editable ? (
              <div>
                <Button variant="primary" type="submit" disabled={saving || !changed}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            ) : (
              <p className={styles.muted}>Only an Owner can change these.</p>
            )}
          </form>
        )}
      </section>

      {updates && <AboutApp view={updates} classes={{ section: styles.section!, heading: styles.heading!, intro: styles.intro!, inline: styles.inline!, muted: styles.muted! }} />}

      {refreshLists && (
        <section className={styles.section} aria-labelledby="location-lists">
          <h2 id="location-lists" className={styles.heading}>
            District, taluka and village lists
          </h2>
          <p className={styles.intro}>
            The lists are kept up to date while submitting. Refresh them all from the portal if something looks out of date. Needs the
            Aaple Sarkar login; takes about 3 minutes.
          </p>
          <div className={styles.inline}>
            <Button
              disabled={typeof refresh === "object"}
              onClick={() => {
                setRefresh({ done: 0, total: 0 });
                refreshLists((done, total) => setRefresh({ done, total })).then(
                  () => setRefresh("done"),
                  (e: unknown) => setRefresh(e instanceof Error ? e.message : "Couldn't refresh the lists."),
                );
              }}
            >
              Refresh lists
            </Button>
            <span role="status" className={styles.muted}>
              {typeof refresh === "object"
                ? refresh.total
                  ? `Reading district ${refresh.done} of ${refresh.total}…`
                  : "Starting…"
                : refresh === "done"
                  ? "Lists refreshed."
                  : (refresh ?? "")}
            </span>
          </div>
        </section>
      )}
    </main>
  );
}
