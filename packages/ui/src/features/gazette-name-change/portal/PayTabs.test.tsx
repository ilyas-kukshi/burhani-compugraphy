import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PayView } from "@bc/contracts";
import { PayTabs } from "./PayTabs";
import { samplePortal } from "./testing";

// Spec 0016: the payment window's strip, one tab per applicant.
const tab = (over: Partial<PayView> & Pick<PayView, "applicantId" | "name" | "step">): PayView => ({ applicationId: "2651990000000000978808", ...over });
const sana = tab({ applicantId: "a1", name: "SANA KHAN", serial: 128, step: "qr", qrExpiresAt: new Date(2026, 11, 21, 19, 42).toISOString() });
const ravi = tab({ applicantId: "a2", name: "RAVI SHAH", serial: 129, step: "ready", applicationId: "2651990000000000978809" });
const neha = tab({ applicantId: "a3", name: "NEHA RAO", serial: 130, step: "paid", message: "Paid on 21/12/2026. Receipt saved." });

const tabs = () => screen.getByRole("tablist", { name: "Payments" });
const panel = () => within(screen.getByRole("tabpanel"));

describe("payment window tabs", () => {
  it("shows a tab per applicant with Sr. No., name and status, the chosen one selected", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [sana, ravi, neha], active: "a1" });
    render(<PayTabs portal={portal} />);
    const all = await within(await screen.findByRole("tablist", { name: "Payments" })).findAllByRole("tab");
    expect(all.map((t) => t.textContent)).toEqual(["Gazz-128 SANA KHANQR showing", "Gazz-129 RAVI SHAHReady", "Gazz-130 NEHA RAOPaid ✓"]);
    expect(all[0]).toHaveAttribute("aria-selected", "true");
    expect(panel().getByText("Scan the QR to pay ₹500 for SANA KHAN (application 2651990000000000978808). It expires at 19:42.")).toBeInTheDocument();
  });

  it("switching tabs asks the app to show that one (which brings up its QR)", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [sana, ravi], active: "a1" });
    const user = userEvent.setup();
    render(<PayTabs portal={portal} />);
    await user.click(within(await screen.findByRole("tablist")).getByRole("tab", { name: /RAVI SHAH/ }));
    expect(portal.calls).toContainEqual(["selectPayTab", "a2"]);
  });

  it("a QR tab: I've paid and Show a new QR act on that tab", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [sana, ravi], active: "a1" });
    const user = userEvent.setup();
    render(<PayTabs portal={portal} />);
    await screen.findByRole("tabpanel");
    await user.click(panel().getByRole("button", { name: "I've paid" }));
    await user.click(panel().getByRole("button", { name: "Show a new QR" }));
    expect(portal.calls).toEqual([
      ["paidCheck", "a1"],
      ["newQr", "a1"],
    ]);
  });

  it("a paid tab stays, with Print, Print receipt and Close tab", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [neha], active: "a3" });
    const user = userEvent.setup();
    render(<PayTabs portal={portal} />);
    await screen.findByRole("tabpanel");
    expect(panel().getByText("NEHA RAO: Paid on 21/12/2026. Receipt saved.")).toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Print" }));
    await user.click(panel().getByRole("button", { name: "Print receipt" }));
    await user.click(panel().getByRole("button", { name: "Close tab" }));
    expect(portal.calls).toEqual([
      ["printPayTab", "a3"],
      ["printPayReceipt", "a3"],
      ["closePayTab", "a3"],
    ]);
  });

  it("closing a tab before paying asks first", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [sana], active: "a1" });
    const user = userEvent.setup();
    render(<PayTabs portal={portal} />);
    await screen.findByRole("tabpanel");
    await user.click(panel().getByRole("button", { name: "Close tab" }));
    expect(panel().getByText("Close without paying? Nothing changes for SANA KHAN.")).toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Keep it open" }));
    expect(portal.calls).toEqual([]);
    await user.click(panel().getByRole("button", { name: "Close tab" }));
    await user.click(panel().getByRole("button", { name: "Close without paying" }));
    expect(portal.calls).toEqual([["closePayTab", "a1"]]);
  });

  it("a tab that stopped says why, with Try again", async () => {
    const portal = samplePortal();
    portal.setPayment({ tabs: [tab({ applicantId: "a4", name: "OM DAS", step: "failed", message: "Log in to Aaple Sarkar first, then Pay again." })], active: "a4" });
    const user = userEvent.setup();
    render(<PayTabs portal={portal} />);
    await screen.findByRole("tabpanel");
    expect(panel().getByText("OM DAS: Log in to Aaple Sarkar first, then Pay again.")).toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Try again" }));
    expect(portal.calls).toEqual([["newQr", "a4"]]);
  });

  it("says when there's nothing open", async () => {
    render(<PayTabs portal={samplePortal()} />);
    expect(await screen.findByText("No payments open. Choose Pay on the dashboard.")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    void tabs;
  });
});
