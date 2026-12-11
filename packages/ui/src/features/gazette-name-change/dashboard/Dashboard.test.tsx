import { describe, expect, it, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, type ApiClient } from "@bc/api-client";
import { Dashboard, type DashboardProps, type SeenStore } from "./Dashboard";

const ALL_FIX_IDS = ["ap-20", "ap-21", "ap-22", "ap-23", "ap-24", "ap-25"];

/** An in-memory "seen" store; pass ALL_FIX_IDS to start with Needs attention collapsed. */
const memoryStore = (initial: string[] = ALL_FIX_IDS): SeenStore & { saved: string[] } => {
  const store = { saved: initial, load: () => store.saved, save: (ids: string[]) => void (store.saved = ids) };
  return store;
};

function setup(props: Partial<DashboardProps> = {}) {
  const user = userEvent.setup();
  const onAction = vi.fn();
  const onNewApplicant = vi.fn();
  const onSubmitToPortal = vi.fn();
  const utils = render(
    <Dashboard
      api={new MockApiClient()}
      capabilities={{ desktop: false }}
      seenStore={memoryStore()}
      onAction={onAction}
      onNewApplicant={onNewApplicant}
      onSubmitToPortal={onSubmitToPortal}
      {...props}
    />,
  );
  return { user, onAction, onNewApplicant, onSubmitToPortal, ...utils };
}

const desktop = (loggedIn = true): Partial<DashboardProps> => ({
  capabilities: { desktop: true },
  desktop: { session: { loggedIn }, onLogin: vi.fn() },
});

const loaded = () => screen.findByRole("tablist", { name: "Stage" });
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));
const rows = () => within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row").slice(1);

// AC 10: stage tabs render All, the five stages and Needs fix as "name (count)"; selecting filters the list.
describe("stage tabs", () => {
  it("shows All, every stage and Needs fix as name (count)", async () => {
    setup();
    await loaded();
    const names = tabs().getAllByRole("tab").map((t) => t.textContent);
    expect(names).toEqual([
      "All (28)",
      "Details entered (4)",
      "Awaiting documents (3)",
      "Ready to submit (2)",
      "Submitted (6)",
      "Paid (7)",
      "Needs fix (6)",
    ]);
    expect(tabs().getByRole("tab", { name: "All (28)" })).toHaveAttribute("aria-selected", "true");
  });

  it("filters the list to the selected stage, and back to everyone with All", async () => {
    const { user } = setup();
    await loaded();
    await user.click(tabs().getByRole("tab", { name: "Submitted (6)" }));
    expect(tabs().getByRole("tab", { name: "Submitted (6)" })).toHaveAttribute("aria-selected", "true");
    expect(rows()).toHaveLength(6);
    await user.click(tabs().getByRole("tab", { name: "All (28)" }));
    expect(rows()).toHaveLength(28);
  });

  it("moves between tabs with the arrow keys", async () => {
    const { user } = setup();
    await loaded();
    tabs().getByRole("tab", { name: "All (28)" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(tabs().getByRole("tab", { name: "Details entered (4)" })).toHaveFocus();
    expect(rows()).toHaveLength(4);
  });
});

// AC 11: website hides desktop-only actions and explains in place.
describe("website vs desktop", () => {
  it("on the website, hides submit, pay and link folder, and shows where to do them", async () => {
    setup({ capabilities: { desktop: false } });
    await loaded();
    expect(screen.queryByRole("checkbox", { name: /for submission/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link folder" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Portal session" })).not.toBeInTheDocument();
    expect(screen.getAllByText("In the desktop app").length).toBeGreaterThan(0);
  });

  it("on the desktop, offers Pay on submitted rows and the portal session strip", async () => {
    const { user, onAction } = setup(desktop(false));
    await loaded();
    const ravi = screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ });
    await user.click(within(ravi).getByRole("button", { name: "Pay" }));
    expect(onAction).toHaveBeenCalledWith("pay", expect.objectContaining({ id: "ap-10" }));
    expect(within(screen.getByRole("region", { name: "Portal session" })).getByText("Not logged in")).toBeInTheDocument();
  });

  it("shows progress on the desktop while a submission is running", async () => {
    setup({ capabilities: { desktop: true }, desktop: { session: { loggedIn: true }, run: { done: 7, total: 12 } } });
    await loaded();
    expect(screen.getByText("Filling 7 of 12")).toBeInTheDocument();
  });

  it("has no approval tick and no Ready to pay panel", async () => {
    setup(desktop());
    await loaded();
    expect(screen.queryByRole("checkbox", { name: /^Approve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ready to pay" })).not.toBeInTheDocument();
  });
});

// AC 13: Submit to portal.
describe("submit to portal", () => {
  it("shows Submit to portal (n) once applicants are ticked, and Clear removes the selection", async () => {
    const { user } = setup(desktop());
    await loaded();
    expect(screen.queryByRole("button", { name: /Submit to portal/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit to portal (1)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("button", { name: /Submit to portal/ })).not.toBeInTheDocument();
  });

  it("select all ticks every ready applicant shown", async () => {
    const { user } = setup(desktop());
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Select all ready to submit" }));
    expect(screen.getByRole("button", { name: "Submit to portal (2)" })).toBeInTheDocument();
  });

  it("asks for confirmation and passes the selection on only when confirmed", async () => {
    const { user, onSubmitToPortal } = setup(desktop(true));
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Select all ready to submit" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (2)" }));
    const dialog = within(screen.getByRole("dialog", { name: "Submit 2 applicants to the portal?" }));
    expect(dialog.getByText("ROHIT SANJAY PATIL")).toBeInTheDocument();
    expect(onSubmitToPortal).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Submit 2 to portal" }));
    expect(onSubmitToPortal).toHaveBeenCalledWith([expect.objectContaining({ id: "ap-08" }), expect.objectContaining({ id: "ap-09" })]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cancelling the confirmation submits nothing and keeps the selection", async () => {
    const { user, onSubmitToPortal } = setup(desktop(true));
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onSubmitToPortal).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Submit to portal (1)" })).toBeInTheDocument();
  });

  it("can't be confirmed while the portal is logged out, and offers Log in", async () => {
    const props = desktop(false);
    const { user } = setup(props);
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Submit 1 to portal" })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Log in" }));
    expect(props.desktop!.onLogin).toHaveBeenCalled();
  });
});

// AC 14: Needs attention collapsible, auto-expanding for newly seen fixes.
describe("needs attention", () => {
  const panel = () => within(screen.getByRole("region", { name: /need fixing/ }));

  it("is collapsed when every fix has been seen, and opens with Show", async () => {
    const { user } = setup({ seenStore: memoryStore(ALL_FIX_IDS) });
    await loaded();
    expect(panel().getByRole("button", { name: "Show" })).toHaveAttribute("aria-expanded", "false");
    expect(panel().queryByRole("listitem")).not.toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Show" }));
    expect(panel().getAllByRole("listitem")).toHaveLength(6);
    expect(panel().getByRole("button", { name: "Hide" })).toHaveAttribute("aria-expanded", "true");
  });

  it("opens by itself when an applicant has newly moved into Needs fix, and remembers them as seen", async () => {
    const store = memoryStore(ALL_FIX_IDS.filter((id) => id !== "ap-22"));
    setup({ seenStore: store });
    await loaded();
    expect(panel().getAllByRole("listitem")).toHaveLength(6);
    expect([...store.saved].sort()).toEqual([...ALL_FIX_IDS].sort());
  });

  it("labels names as old and new, and shows each reason with its action", async () => {
    const { user, onAction } = setup({ ...desktop(), seenStore: memoryStore([]) });
    await loaded();
    expect(panel().getAllByText("Old name").length).toBe(6);
    expect(panel().getAllByText("New name").length).toBe(6);
    expect(panel().getByText("Address is 112 characters; the portal allows 100.")).toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Edit details" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.objectContaining({ id: "ap-21" }));
  });

  it("is not shown when nothing needs fixing", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    expect(screen.queryByRole("region", { name: /need fixing/ })).not.toBeInTheDocument();
  });

  it("shows the reason under the name in the applicant list", async () => {
    setup();
    await loaded();
    const row = screen.getByRole("row", { name: /HARSHADA MILIND KORGAONKAR/ });
    expect(within(row).getByText("Address is 112 characters; the portal allows 100.")).toBeInTheDocument();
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

  it("invites adding the first applicant when there are none, with a single button", async () => {
    const { user, onNewApplicant } = setup({ api: new MockApiClient({ scenario: "empty" }) });
    expect(await screen.findByText("Add your first applicant")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "New applicant" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "New applicant" }));
    expect(onNewApplicant).toHaveBeenCalled();
  });
});

describe("batches and search", () => {
  it("scopes the tabs and list to the selected batch", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    expect(tabs().getByRole("tab", { name: "Paid (7)" })).toBeInTheDocument();
    expect(tabs().getByRole("tab", { name: "Submitted (0)" })).toBeInTheDocument();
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

  it("starts a new applicant from the header", async () => {
    const { user, onNewApplicant } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "New applicant" }));
    expect(onNewApplicant).toHaveBeenCalled();
  });
});
