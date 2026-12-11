import { useCallback, useEffect, useId, useState } from "react";
import { ROLE_IDS, type Person, type RoleId } from "@bc/contracts";
import { ApiForbiddenError, ApiValidationError, type ApiClient } from "@bc/api-client";
import { personChangeProblem, PEOPLE_MESSAGES, roleLabel } from "@bc/core";
import { Button } from "../components/Button";
import { useSession } from "../access/SessionContext";
import styles from "./PeoplePage.module.css";

export interface PeoplePageProps {
  api: ApiClient;
  /** Asks before turning someone off; window.confirm by default. */
  confirm?: (message: string) => boolean;
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; people: Person[] };

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const lastSignIn = (p: Person) => (!p.lastSignInAt ? "Not yet signed in" : isToday(p.lastSignInAt) ? "Signed in today" : `Signed in ${day.format(new Date(p.lastSignInAt))}`);
const nameOf = (p: Person) => p.name ?? p.email;

/** People (spec 0003): who can sign in, with which role. Owner only. Nobody is deleted, only turned off. */
export function PeoplePage({ api, confirm = (m) => window.confirm(m) }: PeoplePageProps) {
  const me = useSession()?.session.person;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  const [busyId, setBusyId] = useState<string | undefined>();

  const fetchPeople = useCallback(async () => {
    try {
      setLoad({ status: "ready", people: await api.listPeople() });
    } catch {
      setLoad({ status: "error" });
    }
  }, [api]);

  useEffect(() => {
    void fetchPeople();
  }, [fetchPeople]);

  const people = load.status === "ready" ? load.people : [];

  const change = async (person: Person, update: { role?: RoleId; active?: boolean }) => {
    if (update.active === false && !confirm(`Turn off ${nameOf(person)}? They'll be signed out and can't sign in until turned on again.`)) return;
    setBusyId(person.id);
    setProblem(undefined);
    setMessage(undefined);
    try {
      const updated = await api.updatePerson(person.id, update);
      setLoad({ status: "ready", people: people.map((p) => (p.id === updated.id ? updated : p)) });
      setMessage(
        update.active === false
          ? `Turned off ${nameOf(updated)}.`
          : update.active === true
            ? `Turned on ${nameOf(updated)}.`
            : `${nameOf(updated)} is now ${roleLabel(updated.role)}.`,
      );
    } catch (e) {
      setProblem(e instanceof ApiForbiddenError ? e.message : "Couldn't save. Check the connection and try again.");
    } finally {
      setBusyId(undefined);
    }
  };

  /** Why this row's controls are off, if they are (the same rules the server applies). */
  const blocked = (person: Person): string | undefined => {
    if (!me) return undefined;
    if (person.fixedOwner) return "Set in Vercel";
    if (person.id === me.id) return "That's you";
    return undefined;
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>People</h1>
        {!adding && (
          <Button
            variant="primary"
            onClick={() => {
              setAdding(true);
              setMessage(undefined);
            }}
          >
            Add person
          </Button>
        )}
      </header>
      <p className={styles.intro}>People sign in with their Google account. Only the people listed here, and turned on, can get in.</p>

      {adding && (
        <AddPerson
          api={api}
          onCancel={() => setAdding(false)}
          onAdded={(person) => {
            setAdding(false);
            setLoad({ status: "ready", people: [...people, person] });
            setMessage(`Added ${person.email}. They can sign in with Google now.`);
          }}
        />
      )}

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

      {load.status === "loading" && <p className={styles.muted}>Loading…</p>}
      {load.status === "error" && (
        <div role="alert" className={styles.problem}>
          <p>Can't reach the server. Check the connection and try again.</p>
          <Button onClick={() => void fetchPeople()}>Try again</Button>
        </div>
      )}
      {load.status === "ready" && (
        <div className={styles.scroller}>
          <table className={styles.table} aria-label="People">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Change</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const reason = blocked(p);
                const roleProblem = (role: RoleId) => (me ? personChangeProblem(me, p, { role }, people) : undefined);
                const offProblem = me ? personChangeProblem(me, p, { active: false }, people) : undefined;
                return (
                  <tr key={p.id} data-off={!p.active || undefined}>
                    <td className={styles.personCell}>
                      <div className={styles.person}>
                        <span className={styles.name}>{p.name ?? p.email}</span>
                        {p.name && <span className={styles.email}>{p.email}</span>}
                      </div>
                    </td>
                    <td data-label="Role">
                      {reason ? (
                        roleLabel(p.role)
                      ) : (
                        <select
                          className={styles.select}
                          aria-label={`Role for ${nameOf(p)}`}
                          value={p.role}
                          disabled={busyId === p.id}
                          title={roleProblem(p.role === "owner" ? "staff" : "owner") ?? undefined}
                          onChange={(e) => void change(p, { role: e.target.value as RoleId })}
                        >
                          {ROLE_IDS.map((r) => (
                            <option key={r} value={r} disabled={r !== p.role && Boolean(roleProblem(r))}>
                              {roleLabel(r)}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td data-label="Status">
                      <span className={styles.status} data-active={p.active || undefined}>
                        {p.active ? "Active" : "Turned off"}
                      </span>
                      <span className={styles.signIn}>{lastSignIn(p)}</span>
                    </td>
                    <td className={styles.actions}>
                      {reason ? (
                        <span className={styles.reason}>{reason}</span>
                      ) : p.active ? (
                        <>
                          <Button variant="quiet" disabled={busyId === p.id || Boolean(offProblem)} onClick={() => void change(p, { active: false })}>
                            Turn off
                          </Button>
                          {offProblem && <span className={styles.reason}>{offProblem === PEOPLE_MESSAGES.lastOwner ? "The only active Owner" : offProblem}</span>}
                        </>
                      ) : (
                        <Button variant="quiet" disabled={busyId === p.id} onClick={() => void change(p, { active: true })}>
                          Turn on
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
    </main>
  );
}

function AddPerson({ api, onAdded, onCancel }: { api: ApiClient; onAdded: (p: Person) => void; onCancel: () => void }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleId>("staff");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const add = async () => {
    setSaving(true);
    setError(undefined);
    try {
      onAdded(await api.addPerson({ email, role }));
    } catch (e) {
      setError(e instanceof ApiValidationError ? (e.errors.email ?? e.message) : e instanceof ApiForbiddenError ? e.message : "Couldn't add. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className={styles.add}
      aria-label="Add person"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <div className={styles.field} data-invalid={error ? true : undefined}>
        <label htmlFor={`${id}-email`}>Google email</label>
        <input
          id={`${id}-email`}
          className={styles.input}
          type="email"
          autoComplete="off"
          value={email}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error && (
          <p id={`${id}-error`} className={styles.error}>
            {error}
          </p>
        )}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-role`}>Role</label>
        <select id={`${id}-role`} className={styles.select} value={role} onChange={(e) => setRole(e.target.value as RoleId)}>
          {ROLE_IDS.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.addButtons}>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Adding…" : "Add"}
        </Button>
      </div>
      <p className={styles.hint}>Their name fills in from Google the first time they sign in.</p>
    </form>
  );
}
