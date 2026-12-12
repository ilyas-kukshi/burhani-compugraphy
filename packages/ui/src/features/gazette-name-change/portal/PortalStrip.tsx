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
  const payment = view.payment;
  if (payment) {
    const who = payment.name;
    const until = payment.qrExpiresAt ? new Date(payment.qrExpiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
    const label =
      payment.step === "qr"
        ? `Scan the QR in the portal window to pay ₹500 for ${who}. Expires at ${until}.`
        : payment.step === "opening" || payment.step === "checking"
          ? `Paying ${who}: ${payment.message ?? "one moment…"}`
          : `${payment.name}: ${payment.message ?? ""}`;
    const tone = payment.step === "paid" ? "ok" : payment.step === "qr" || payment.step === "opening" || payment.step === "checking" ? "busy" : "warn";
    const open = payment.step === "qr" || payment.step === "manual" || payment.step === "not_yet";
    return (
      <Strip tone={tone} label={label}>
        {open && (
          <Button variant="primary" onClick={() => void portal.paidCheck()}>
            {payment.step === "not_yet" ? "Check again" : "I've paid"}
          </Button>
        )}
        {open && (
          <Button variant="quiet" onClick={() => void portal.newQr()}>
            Show a new QR
          </Button>
        )}
        {payment.step !== "paid" && payment.step !== "failed" && (
          <Button variant="quiet" onClick={() => void portal.cancelPayment()}>
            Cancel
          </Button>
        )}
        {(payment.step === "paid" || payment.step === "failed") && (
          <Button variant="quiet" onClick={view.dismissPayment}>
            Dismiss
          </Button>
        )}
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
