import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckPortalDialog } from "./CheckPortalDialog";
import { JournalDialog } from "./JournalDialog";
import { PortalStrip } from "./PortalStrip";
import { samplePortal } from "./testing";
import { usePortal } from "./usePortal";

function Strip({ portal }: { portal: ReturnType<typeof samplePortal> }) {
  const view = usePortal(portal);
  return view ? <PortalStrip portal={portal} view={view} /> : null;
}

const strip = () => within(screen.getByRole("region", { name: "Aaple Sarkar" }));

// Spec 0005 AC 4, 9: the strip.
describe("Aaple Sarkar strip", () => {
  it("follows the portal: not logged in, logged in, needs the service, unreachable", async () => {
    const portal = samplePortal("logged_out");
    const user = userEvent.setup();
    render(<Strip portal={portal} />);
    expect(await screen.findByText("Not logged in to Aaple Sarkar")).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Log in" }));
    expect(portal.calls).toContainEqual(["login"]);
    portal.setStatus("ready");
    expect(await screen.findByText("Logged in to Aaple Sarkar")).toBeInTheDocument();
    expect(strip().getByRole("button", { name: "Open portal" })).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Log out" }));
    expect(portal.calls).toContainEqual(["logout"]);
    portal.setStatus("needs_service");
    expect(await screen.findByText(/Open “Change in Name” in the portal window/)).toBeInTheDocument();
    portal.setStatus("unreachable");
    expect(await screen.findByText("Can't reach Aaple Sarkar")).toBeInTheDocument();
    expect(strip().getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("asks to log in again when a run pauses", async () => {
    const portal = samplePortal("logged_out");
    portal.setRun({ batchId: "b", total: 8, progress: { index: 3, total: 8, applicantId: "a", step: "checking", paused: true }, stopping: false, paused: true });
    render(<Strip portal={portal} />);
    expect(await screen.findByText("Paused at applicant 3 of 8: log in to Aaple Sarkar to continue.")).toBeInTheDocument();
    expect(strip().getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });

  it("sums up a finished run", async () => {
    const portal = samplePortal("ready");
    const user = userEvent.setup();
    portal.setRun({ batchId: "b", total: 8, stopping: false, paused: false, result: { submitted: ["1", "2", "3", "4", "5", "6"], failed: ["7"], skipped: ["8"], notStarted: [], stopped: false } });
    render(<Strip portal={portal} />);
    expect(await screen.findByText("Submitted 6 of 8 · 1 needs fixing · 1 skipped")).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByText("Logged in to Aaple Sarkar")).toBeInTheDocument();
  });

  it("offers Continue after the app closed mid-run (AC 9)", async () => {
    const portal = samplePortal("ready");
    portal.interruptedRun = { batchId: "b", applicantIds: ["a", "b", "c", "d"], reached: 3 };
    const user = userEvent.setup();
    render(<Strip portal={portal} />);
    expect(await screen.findByText("Submitting stopped at applicant 3 of 4 when the app closed.")).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Continue" }));
    expect(portal.calls).toContainEqual(["continueInterrupted"]);
  });
});

// Spec 0005 AC 8: "may have been created" is never retried without the operator.
describe("Check portal", () => {
  it("opens the portal's list, and saves an ID found there", async () => {
    const user = userEvent.setup();
    const onFound = vi.fn(async () => undefined);
    const onOpenHistory = vi.fn();
    const onClose = vi.fn();
    render(<CheckPortalDialog name="ANITA SHAH" onOpenHistory={onOpenHistory} onFound={onFound} onNotCreated={vi.fn()} onClose={onClose} />);
    const dialog = within(screen.getByRole("dialog", { name: "Check the portal for ANITA SHAH" }));
    await user.click(dialog.getByRole("button", { name: "Open the portal's list" }));
    expect(onOpenHistory).toHaveBeenCalled();
    const save = dialog.getByRole("button", { name: "Save ID and finish" });
    expect(save).toBeDisabled();
    await user.type(dialog.getByLabelText("Application ID, if you found it"), "2651 4188 2239 6001 2345 67");
    await user.click(save);
    expect(onFound).toHaveBeenCalledWith("26514188223960012345 67".replace(/\s/g, ""));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("submits again only when the operator says it isn't there", async () => {
    const user = userEvent.setup();
    const onNotCreated = vi.fn(async () => undefined);
    render(<CheckPortalDialog name="ANITA SHAH" onOpenHistory={vi.fn()} onFound={vi.fn()} onNotCreated={onNotCreated} onClose={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "It's not there: submit again" }));
    expect(onNotCreated).toHaveBeenCalled();
  });
});

describe("What happened", () => {
  it("lists the steps, with the portal window where one failed", async () => {
    render(
      <JournalDialog
        name="ANITA SHAH"
        load={async () => [
          { at: "2026-12-12T05:00:00.000Z", step: "open_form" },
          { at: "2026-12-12T05:00:05.000Z", step: "failed", note: "Portal filling stopped: the form didn't load", screenshot: "data:image/png;base64,AAAA" },
        ]}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByText("Opening the form")).toBeInTheDocument();
    expect(screen.getByText(/the form didn't load/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "The portal window when “Stopped” stopped" })).toBeInTheDocument();
  });
});

// Spec 0006: paying, in the strip.
describe("paying", () => {
  const base = { applicantId: "ap-10", name: "JOHN DOE", applicationId: "2651990042239600378808" };

  it("shows the QR step with I've paid, Show a new QR and Cancel", async () => {
    const portal = samplePortal("ready");
    portal.setPayment({ ...base, step: "qr", qrExpiresAt: new Date(2026, 11, 12, 15, 42).toISOString() });
    const user = userEvent.setup();
    render(<Strip portal={portal} />);
    expect(await screen.findByText(/Scan the QR in the portal window to pay ₹500 for JOHN DOE\. Expires at 15:42\./)).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "I've paid" }));
    await user.click(strip().getByRole("button", { name: "Show a new QR" }));
    await user.click(strip().getByRole("button", { name: "Cancel" }));
    expect(portal.calls).toEqual([["paidCheck"], ["newQr"], ["cancelPayment"]]);
  });

  it("shows the payment ahead of a finished batch's result", async () => {
    const portal = samplePortal("ready");
    portal.setRun({ batchId: "b", total: 2, stopping: false, paused: false, result: { submitted: ["1", "2"], failed: [], skipped: [], notStarted: [], stopped: false } });
    portal.setPayment({ ...base, step: "qr", qrExpiresAt: new Date(2026, 11, 12, 15, 42).toISOString() });
    render(<Strip portal={portal} />);
    expect(await screen.findByText(/Scan the QR in the portal window/)).toBeInTheDocument();
  });

  it("hands the window over when the payment site looked different", async () => {
    const portal = samplePortal("ready");
    portal.setPayment({ ...base, step: "manual", message: "The payment site looked different at “UPI”. Choose UPI and show the QR in the portal window, then pay." });
    render(<Strip portal={portal} />);
    expect(await screen.findByText(/looked different at “UPI”/)).toBeInTheDocument();
    expect(strip().getByRole("button", { name: "I've paid" })).toBeInTheDocument();
  });

  it("says when the portal doesn't show it yet, and when it's paid", async () => {
    const portal = samplePortal("ready");
    portal.setPayment({ ...base, step: "not_yet", message: "The portal doesn't show this payment yet. It can take a few minutes." });
    const user = userEvent.setup();
    render(<Strip portal={portal} />);
    expect(await screen.findByText(/doesn't show this payment yet/)).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Check again" }));
    expect(portal.calls).toContainEqual(["paidCheck"]);
    portal.setPayment({ ...base, step: "paid", message: "Paid on 12/12/2026. Receipt saved." });
    expect(await screen.findByText("JOHN DOE: Paid on 12/12/2026. Receipt saved.")).toBeInTheDocument();
    await user.click(strip().getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByText("Logged in to Aaple Sarkar")).toBeInTheDocument();
  });
});
