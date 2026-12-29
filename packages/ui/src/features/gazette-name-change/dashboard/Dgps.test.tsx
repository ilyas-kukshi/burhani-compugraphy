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
    expect(await screen.findByText("2 approved, 1 still waiting.")).toBeInTheDocument();
    expect(portal.calls).toContainEqual(["checkDgps"]);
    portal.dgpsResult = { ...portal.dgpsResult, ok: false, approved: 0, pending: 0, remaining: 3 };
    await user.click(screen.getByRole("button", { name: "Check status" }));
    expect(await screen.findByText("Couldn't reach DGPS. Try again later.")).toBeInTheDocument();
  });
});

// Spec 0013.
describe("Published and gazette pages", () => {
  it("lists Published applicants with where they were printed, and flags Approved ones not printed after 4 weeks", async () => {
    const { user } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Published (2)" }));
    expect(row(/ARIF PATEL/)).toHaveTextContent("M-26412081");
    expect(within(screen.getByRole("region", { name: "Gazette issue 3390" })).getAllByRole("row")).toHaveLength(3);
    await user.click(tabs().getByRole("tab", { name: "Approved (2)" }));
    expect(row(/NILESH DATTA GHARAT/)).toHaveTextContent("Not in the gazette 4 weeks after approval. Check with DGPS.");
    expect(row(/RUBINA SAYYED/)).not.toHaveTextContent("Not in the gazette");
  });

  it("Check status is on the Approved tab too, and says who is now in the gazette", async () => {
    const portal = samplePortal("ready");
    portal.dgpsResult = { at: new Date().toISOString(), trigger: "button", ok: true, approved: 1, rejected: 0, pending: 1, unreadable: 0, remaining: 0, published: 1 };
    const { user } = setup({ capabilities: { desktop: true }, portal, locations: testLocations });
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Approved (2)" }));
    await user.click(screen.getByRole("button", { name: "Check status" }));
    expect(await screen.findByText("1 now in the gazette, 1 still waiting.")).toBeInTheDocument();
  });

  it("on the website, Published rows can't be selected", async () => {
    const { user } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Published (2)" }));
    expect(screen.queryByRole("checkbox", { name: /gazette pages/ })).not.toBeInTheDocument();
  });

  it("desktop: select, make the pages, see the summary and the files", async () => {
    const portal = samplePortal("ready");
    portal.gazetteResult = { folder: "/Users/ilyas/Gazette", made: 1, madeIds: ["ap-g1"], files: 2, problems: [{ name: "MEENA RAJENDRA SHETTY", registrationNumber: "M-26412083", reason: "M-26412083 isn't in this issue (batch 3390)." }] };
    const { user } = setup({ capabilities: { desktop: true }, portal, locations: testLocations });
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: "Published (2)" }));
    await user.click(screen.getByRole("checkbox", { name: "Select ARIF PATEL for gazette pages" }));
    await user.click(screen.getByRole("checkbox", { name: "Select MEENA RAJU SHETTY for gazette pages" }));
    await user.click(within(screen.getByRole("region", { name: "Selected for gazette pages" })).getByRole("button", { name: "Gazette pages (2)" }));
    expect(await screen.findByText("Made pages for 1 applicant: 1 file and 1 combined file.")).toBeInTheDocument();
    expect(screen.getByText("MEENA RAJENDRA SHETTY: M-26412083 isn't in this issue (batch 3390).")).toBeInTheDocument();
    const [, requests] = portal.calls.find(([c]) => c === "gazettePages")!;
    expect(requests).toEqual([
      { id: "ap-g1", applicationId: "2651741652239600442081", registrationNumber: "M-26412081", name: "ARIF YUSUF PATEL", batch: "3390", serial: expect.stringMatching(/^Gazz-\d+$/) },
      { id: "ap-g2", applicationId: "2651741652239600442083", registrationNumber: "M-26412083", name: "MEENA RAJENDRA SHETTY", batch: "3390", serial: expect.stringMatching(/^Gazz-\d+$/) },
    ]);
    await user.click(screen.getByRole("button", { name: "Show files" }));
    expect(portal.calls).toContainEqual(["gazetteShow", "/Users/ilyas/Gazette"]);
  });
});
