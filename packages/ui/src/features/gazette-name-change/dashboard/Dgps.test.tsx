import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

// Spec 0012.
function setup(props: Partial<DashboardProps> = {}, api = new MockApiClient()) {
  const user = userEvent.setup();
  const onAction = vi.fn();
  render(<Dashboard api={api} capabilities={{ desktop: false }} onAction={onAction} onNewApplicant={() => {}} onSubmitToPortal={async () => {}} {...props} />);
  return { user, onAction, api };
}
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));
const row = (name: RegExp) => screen.getByRole("row", { name });

describe("DGPS's decision on the dashboard", () => {
  it("lists Approved applicants with their registration number and View on DGPS", async () => {
    const { user, onAction } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Approved (2)" }));
    expect(row(/NILESH DATTA GHARAT/)).toHaveTextContent("M-26412091");
    await user.click(within(row(/NILESH DATTA GHARAT/)).getByRole("button", { name: "View on DGPS" }));
    expect(onAction).toHaveBeenCalledWith("view_on_dgps", expect.objectContaining({ applicationId: "2651741652239600442091" }));
  });

  it("shows a DGPS rejection in Needs fix with DGPS's words", async () => {
    setup();
    await screen.findByRole("tablist", { name: "Stage" });
    const r = row(/FARHAN ABDUL QURESHI/);
    expect(r).toHaveTextContent("Rejected by DGPS: Your application rejected by DGPS. Reason: affidavit name doesn't match the ID proof.");
    expect(within(r).getByRole("button", { name: "View on DGPS" })).toBeInTheDocument();
  });

  it("on Paid: says what's not decided yet and when DGPS was last checked (website)", async () => {
    const { user } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Paid (7)" }));
    expect(row(/SACHIN ARUN KADAM/)).toHaveTextContent(/Not decided yet, checked/);
    expect(await screen.findByText("DGPS hasn't been checked yet. The desktop app checks once a day.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check status" })).not.toBeInTheDocument();
  });

  it("Check status (desktop) asks DGPS and says what it found", async () => {
    const portal = samplePortal("ready");
    portal.dgpsResult = { at: new Date().toISOString(), trigger: "button", ok: true, approved: 2, rejected: 0, pending: 1, unreadable: 0, remaining: 0 };
    const { user } = setup({ capabilities: { desktop: true }, portal, locations: testLocations });
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Paid (7)" }));
    await user.click(screen.getByRole("button", { name: "Check status" }));
    expect(await screen.findByText("2 approved, 1 not decided yet.")).toBeInTheDocument();
    expect(portal.calls).toContainEqual(["checkDgps"]);
    portal.dgpsResult = { ...portal.dgpsResult, ok: false, approved: 0, pending: 0, remaining: 3 };
    await user.click(screen.getByRole("button", { name: "Check status" }));
    expect(await screen.findByText("Couldn't reach DGPS. Try again later.")).toBeInTheDocument();
  });
});
