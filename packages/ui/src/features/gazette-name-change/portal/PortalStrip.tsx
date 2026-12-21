import type { ReactNode } from "react";
import { Button } from "../../../components/Button";
import type { DesktopPortal } from "./adapter";
import { STEP_LABELS } from "./adapter";
import type { PortalView } from "./usePortal";
import styles from "./PortalStrip.module.css";

interface Props {
  portal: DesktopPortal;
  view: PortalView;
}

const STATUS_TEXT = {
  checking: "Checking Aaple Sarkar…",
  ready: "Logged in to Aaple Sarkar",
  needs_service: "Logged in. Open “Change in Name” in the portal window to continue.",
  logged_out: "Not logged in to Aaple Sarkar",
  unreachable: "Can't reach Aaple Sarkar",
} as const;

/**
 * Desktop only (spec 0005): is Aaple Sarkar ready, and how far is the run. Always one line, with the
 * one or two actions that make sense right now.
 */
export function PortalStrip({ portal, view }: Props) {
  const { status, run, interrupted, watching } = view;

  if (run && !run.result) {
    const p = run.progress;
    if (run.paused) {
      return (
        <Strip tone="warn" label={`Paused at applicant ${p?.index ?? 1} of ${run.total}: log in to Aaple Sarkar to continue.`}>
          <Button variant="primary" onClick={() => void portal.login()}>
            Log in
          </Button>
        </Strip>
      );
    }
    const step = p ? STEP_LABELS[p.step] ?? p.step : "Starting";
    return (
      <Strip tone="busy" label={run.stopping ? "Stopping after this step…" : `Submitting ${p?.index ?? 1} of ${run.total}${run.name ? ` · ${run.name}` : ""} · ${step}`}>
        <progress className={styles.progress} max={run.total} value={Math.max(0, (p?.index ?? 1) - 1)} aria-hidden="true" />
        <Button variant="quiet" onClick={() => view.setWatching(!watching)}>
          {watching ? "Hide" : "Watch"}
        </Button>
        {!run.stopping && (
          <Button variant="quiet" onClick={() => void portal.stop()}>
            Stop
          </Button>
        )}
      </Strip>
    );
  }

  // A payment started after a batch finished comes before that batch's result.
  const tabs = view.payment?.tabs ?? [];
  if (tabs.length > 0) {
    const paid = tabs.filter((t) => t.step === "paid").length;
    const one = tabs.length === 1 ? tabs[0]! : undefined;
    const until = one?.qrExpiresAt ? new Date(one.qrExpiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
    const label = !one
      ? `Paying ${tabs.length} applicants: ${paid} paid.`
      : one.step === "qr"
        ? `Scan the QR in the payment window to pay ₹500 for ${one.name}. Expires at ${until}.`
        : one.step === "opening" || one.step === "checking" || one.step === "ready"
          ? `Paying ${one.name}: ${one.message ?? "one moment…"}`
          : `${one.name}: ${one.message ?? ""}`;
    const tone = paid === tabs.length ? "ok" : tabs.some((t) => t.step === "failed" || t.step === "manual" || t.step === "not_yet") ? "warn" : "busy";
    return (
      <Strip tone={tone} label={label}>
        <Button variant="primary" onClick={() => void portal.showPayments()}>
          Show payment window
        </Button>
        <Button variant="quiet" onClick={() => void portal.cancelPayment()}>
          Close payment window
        </Button>
      </Strip>
    );
  }

  if (run?.result) {
    const { submitted, failed, skipped, notStarted } = run.result;
    const parts = [
      `Submitted ${submitted.length} of ${run.total}`,
      failed.length ? `${failed.length} ${failed.length === 1 ? "needs" : "need"} fixing` : "",
      skipped.length ? `${skipped.length} skipped` : "",
      notStarted.length ? `${notStarted.length} not started` : "",
    ].filter(Boolean);
    return (
      <Strip tone={failed.length || skipped.length ? "warn" : "ok"} label={parts.join(" · ")}>
        <Button variant="quiet" onClick={view.dismissRun}>
          Dismiss
        </Button>
      </Strip>
    );
  }

  if (interrupted) {
    return (
      <Strip tone="warn" label={`Submitting stopped at applicant ${interrupted.reached} of ${interrupted.applicantIds.length} when the app closed.`}>
        <Button
          variant="primary"
          disabled={status !== "ready"}
          onClick={() => {
            view.forgetInterrupted();
            void portal.continueInterrupted();
          }}
        >
          Continue
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            view.forgetInterrupted();
            void portal.dropInterrupted();
          }}
        >
          Stop here
        </Button>
      </Strip>
    );
  }

  return (
    <Strip tone={status === "ready" ? "ok" : status === "checking" ? "busy" : "warn"} label={STATUS_TEXT[status]}>
      {status === "logged_out" && (
        <Button variant="quiet" onClick={() => void portal.login()}>
          Log in
        </Button>
      )}
      {status === "needs_service" && (
        <Button variant="quiet" onClick={() => void portal.login()}>
          Show portal
        </Button>
      )}
      {status === "unreachable" && (
        <Button variant="quiet" onClick={() => void portal.recheck()}>
          Try again
        </Button>
      )}
      {status === "ready" && (
        <>
          <Button variant="quiet" onClick={() => void portal.show()}>
            Open portal
          </Button>
          <Button variant="quiet" onClick={() => void portal.logout()}>
            Log out
          </Button>
        </>
      )}
    </Strip>
  );
}

function Strip({ tone, label, children }: { tone: "ok" | "warn" | "busy"; label: string; children?: ReactNode }) {
  return (
    <section aria-label="Aaple Sarkar" className={styles.strip}>
      <span className={styles.status} data-tone={tone} role="status">
        {label}
      </span>
      {children}
    </section>
  );
}
