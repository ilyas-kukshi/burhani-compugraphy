import { useEffect, useState } from "react";
import type { PayView, PayWindowView } from "@bc/contracts";
import { formatSerial } from "@bc/core";
import { Button } from "../../../components/Button";
import type { DesktopPortal } from "./adapter";
import styles from "./PayTabs.module.css";

/** How each tab names its state. */
const STATUS: Record<PayView["step"], string> = {
  opening: "Opening…",
  ready: "Ready",
  qr: "QR showing",
  manual: "Pay by hand",
  checking: "Checking…",
  not_yet: "Not paid yet",
  paid: "Paid ✓",
  failed: "Stopped",
};

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });

/** What the chosen tab says. */
function message(t: PayView): string {
  if (t.step === "qr") return `Scan the QR to pay ₹500 for ${t.name} (application ${t.applicationId}).${t.qrExpiresAt ? ` It expires at ${time(t.qrExpiresAt)}.` : ""}`;
  if (t.step === "ready") return `${t.name}: payment summary checked. The QR shows when you choose this tab.`;
  if (t.step === "opening" || t.step === "checking") return `${t.name}: ${t.message ?? "one moment…"}`;
  return `${t.name}: ${t.message ?? ""}`;
}

/** Steps where money may be on its way: closing asks first. */
const UNPAID_OPEN: PayView["step"][] = ["opening", "ready", "qr", "manual", "checking", "not_yet"];

/**
 * The payment window's strip (spec 0016): one tab per applicant, and what to do in the chosen one. The page
 * itself (summary, QR, the portal after paying) shows below it, in the window.
 */
export type PayPortal = Pick<DesktopPortal, "payment" | "onPayment" | "selectPayTab" | "paidCheck" | "newQr" | "printPayTab" | "printPayReceipt" | "closePayTab">;

export function PayTabs({ portal }: { portal: PayPortal }) {
  const [view, setView] = useState<PayWindowView | undefined>();
  const [confirmClose, setConfirmClose] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();

  useEffect(() => {
    let live = true;
    void portal.payment().then((v) => live && setView(v));
    const off = portal.onPayment(setView);
    return () => {
      live = false;
      off();
    };
  }, [portal]);

  const tabs = view?.tabs ?? [];
  if (tabs.length === 0) return <p className={styles.empty}>No payments open. Choose Pay on the dashboard.</p>;
  const active = tabs.find((t) => t.applicantId === view?.active) ?? tabs[0]!;
  const id = active.applicantId;
  const asking = confirmClose === id;
  const act = (call: Promise<unknown>) => void call.catch((e: unknown) => setProblem(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Something went wrong."));

  return (
    <div className={styles.bar}>
      <div role="tablist" aria-label="Payments" className={styles.tabs}>
        {tabs.map((t) => (
          <button
            key={t.applicantId}
            type="button"
            role="tab"
            id={`pay-tab-${t.applicantId}`}
            aria-selected={t.applicantId === id}
            aria-controls="pay-panel"
            className={styles.tab}
            data-step={t.step}
            onClick={() => {
              setConfirmClose(undefined);
              setProblem(undefined);
              if (t.applicantId !== id || t.step === "ready") act(portal.selectPayTab(t.applicantId));
            }}
          >
            <span className={styles.who}>{t.serial !== undefined ? `${formatSerial(t.serial)} ${t.name}` : t.name}</span>
            <span className={styles.state}>{STATUS[t.step]}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="pay-panel" aria-labelledby={`pay-tab-${id}`} className={styles.panel} data-step={active.step}>
        {asking ? (
          <>
            <span className={styles.message}>Close without paying? Nothing changes for {active.name}.</span>
            <Button variant="quiet" onClick={() => setConfirmClose(undefined)}>
              Keep it open
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmClose(undefined);
                act(portal.closePayTab(id));
              }}
            >
              Close without paying
            </Button>
          </>
        ) : (
          <>
            <span className={styles.message} role="status">
              {message(active)}
            </span>
            {(active.step === "qr" || active.step === "manual" || active.step === "not_yet") && (
              <>
                <Button variant="primary" onClick={() => act(portal.paidCheck(id))}>
                  {active.step === "not_yet" ? "Check again" : "I've paid"}
                </Button>
                <Button variant="quiet" onClick={() => act(portal.newQr(id))}>
                  Show a new QR
                </Button>
              </>
            )}
            {active.step === "ready" && (
              <Button variant="primary" onClick={() => act(portal.selectPayTab(id))}>
                Show QR
              </Button>
            )}
            {active.step === "failed" && (
              <Button variant="primary" onClick={() => act(portal.newQr(id))}>
                Try again
              </Button>
            )}
            {active.step === "paid" && (
              <>
                <Button variant="primary" onClick={() => act(portal.printPayTab(id))}>
                  Print
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    act(
                      portal.printPayReceipt(id).then((p) => {
                        if (p) setProblem(p);
                      }),
                    )
                  }
                >
                  Print receipt
                </Button>
              </>
            )}
            <Button variant="quiet" onClick={() => (UNPAID_OPEN.includes(active.step) ? setConfirmClose(id) : act(portal.closePayTab(id)))}>
              Close tab
            </Button>
          </>
        )}
        {problem && (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}
