import { describe, expect, it, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, type ApiClient } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";

function setup(props: Partial<DashboardProps> = {}) {
  const user = userEvent.setup();
  const onAction = vi.fn();
  const onNewApplicant = vi.fn();
  const onPayAll = vi.fn();
  const utils = render(
    <Dashboard
      api={new MockApiClient()}
      capabilities={{ desktop: false }}
      onAction={onAction}
      onNewApplicant={onNewApplicant}
      onPayAll={onPayAll}
      {...props}
    />,
  );
  return { user, onAction, onNewApplicant, onPayAll, ...utils };
}

const loaded = () => screen.findByRole("navigation", { name: "Pipeline" });
const rail = () => within(screen.getByRole("navigation", { name: "Pipeline" }));
const rows = () => within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row").slice(1);

// AC 10: pipeline renders all six stages plus Needs fix with counts; clicking filters the list.
describe("pipeline", () => {
  it("shows every stage and Needs fix with its count", async () => {
    setup();
    await loaded();
    const expected: Array<[string, number]> = [
      ["Details entered", 4],
      ["Awaiting documents", 3],
      ["Ready to submit", 2],
      ["Submitted", 4],
      ["Approved", 2],
      ["Paid", 7],
      ["Needs fix", 6],
    ];
    for (const [label, count] of expected) {
      expect(rail().getByRole("button", { name: `${label}: ${count}` })).toBeInTheDocument();
    }
  });

  it("filters the list to a stage when clicked, and clears it when clicked again", async () => {
    const { user } = setup();
    await loaded();
    const submitted = rail().getByRole("button", { name: "Submitted: 4" });
    await user.click(submitted);
    expect(submitted).toHaveAttribute("aria-pressed", "true");
    expect(rows()).toHaveLength(4);
    await user.click(submitted);
    expect(submitted).toHaveAttribute("aria-pressed", "false");
    expect(rows()).toHaveLength(28);
  });
});

// AC 11: website hides desktop-only actions and explains in place.
describe("website vs desktop", () => {
  it("on the website, explains that payment runs in the desktop app and hides desktop-only controls", async () => {
    setup({ capabilities: { desktop: false } });
    await loaded();
    expect(screen.getByText("Payment runs in the desktop app.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay all approved" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Portal session" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link folder" })).not.toBeInTheDocument();
  });

  it("on the desktop, offers Pay all approved, desktop actions and the portal session strip", async () => {
    const { user, onPayAll } = setup({
      capabilities: { desktop: true },
      desktop: { session: { loggedIn: false }, onLogin: vi.fn() },
    });
    await loaded();
    await user.click(screen.getByRole("button", { name: "Pay all approved" }));
    expect(onPayAll).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: "ap-14" })]));
    expect(screen.getAllByRole("button", { name: "Link folder" }).length).toBeGreaterThan(0);
    expect(within(screen.getByRole("region", { name: "Portal session" })).getByText("Not logged in")).toBeInTheDocument();
  });

  it("shows batch progress on the desktop while a run is in progress", async () => {
    setup({ capabilities: { desktop: true }, desktop: { session: { loggedIn: true }, run: { done: 7, total: 12 } } });
    await loaded();
    expect(screen.getByText("Filling 7 of 12")).toBeInTheDocument();
  });
});

// AC 12: empty, connecting and unreachable states render the specified copy.
describe("states", () => {
  it("shows Connecting… while the server responds", async () => {
    setup({ api: new MockApiClient({ delayMs: 50 }) });
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
    await loaded();
  });

  it("shows the unreachable message with Retry, and retries", async () => {
    const api: ApiClient = new MockApiClient({ scenario: "unreachable" });
    const spy = vi.spyOn(api, "listApplicants");
    const { user } = setup({ api });
    expect(await screen.findByText("Can't reach the server. Check the connection and try again.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
  });

  it("invites adding the first applicant when there are none", async () => {
    const { user, onNewApplicant } = setup({ api: new MockApiClient({ scenario: "empty" }) });
    expect(await screen.findByText("Add your first applicant")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "New applicant" })[0]!);
    expect(onNewApplicant).toHaveBeenCalled();
  });
});

describe("batches, search, attention and approval", () => {
  it("scopes the pipeline and list to the selected batch", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    expect(rail().getByRole("button", { name: "Paid: 7" })).toBeInTheDocument();
    expect(rail().getByRole("button", { name: "Submitted: 0" })).toBeInTheDocument();
    expect(rows()).toHaveLength(7);
  });

  it("searches by name and by application ID", async () => {
    const { user } = setup();
    await loaded();
    const search = screen.getByRole("searchbox", { name: "Search name or application ID" });
    await user.type(search, "verma");
    expect(rows()).toHaveLength(1);
    await user.clear(search);
    await user.type(search, "26521 41882");
    expect(rows()).toHaveLength(1);
  });

  it("lists every applicant that needs fixing, with its reason and action", async () => {
    const { user, onAction } = setup({ capabilities: { desktop: true } });
    await loaded();
    const section = within(screen.getByRole("region", { name: "Needs attention" }));
    expect(section.getAllByRole("listitem")).toHaveLength(6);
    expect(section.getByText("Address is 112 characters; the portal allows 100.")).toBeInTheDocument();
    await user.click(section.getByRole("button", { name: "Edit details" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.objectContaining({ id: "ap-21" }));
  });

  it("approves a submitted applicant with a tick, updating the counts", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Approve RAVI KUMAR SHARMA" }));
    await waitFor(() => expect(rail().getByRole("button", { name: "Approved: 3" })).toBeInTheDocument());
    expect(rail().getByRole("button", { name: "Submitted: 3" })).toBeInTheDocument();
  });

  it("starts a new applicant from the header", async () => {
    const { user, onNewApplicant } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "New applicant" }));
    expect(onNewApplicant).toHaveBeenCalled();
  });
});
