import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

// Spec 0016: select Submitted applicants and pay them, one tab each.
function setup(props: Partial<DashboardProps> = {}) {
  const user = userEvent.setup();
  render(<Dashboard api={new MockApiClient()} capabilities={{ desktop: false }} onAction={vi.fn()} onNewApplicant={() => {}} onSubmitToPortal={async () => {}} {...props} />);
  return { user };
}
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));

describe("Pay several", () => {
  it("desktop: tick Submitted rows and Pay (N) opens them in the payment window", async () => {
    const portal = samplePortal("ready");
    portal.payResult = { opened: 1, alreadyPaid: 1 };
    const { user } = setup({ capabilities: { desktop: true }, portal, locations: testLocations });
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Submitted/ }));
    await user.click(screen.getByRole("checkbox", { name: "Select RAVI KUMAR SHARMA to pay" }));
    await user.click(screen.getAllByRole("checkbox", { name: /^Select .+ to pay$/, checked: false })[0]!);
    await user.click(within(screen.getByRole("region", { name: "Selected to pay" })).getByRole("button", { name: "Pay (2)" }));
    const [, ids] = portal.calls.find(([c]) => c === "pay")!;
    expect(ids).toHaveLength(2);
    expect(ids).toContain("ap-10");
    expect(await screen.findByText("Opened 1 payment in the payment window. 1 was already paid and moved to Paid.")).toBeInTheDocument();
  });

  it("on the website, Submitted rows can't be selected", async () => {
    const { user } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Submitted/ }));
    expect(screen.queryByRole("checkbox", { name: /to pay/ })).not.toBeInTheDocument();
  });
});
