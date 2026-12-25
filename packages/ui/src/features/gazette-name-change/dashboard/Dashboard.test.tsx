import { describe, expect, it, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, type ApiClient } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

function setup(props: Partial<DashboardProps> = {}) {
  const user = userEvent.setup();
  const onAction = vi.fn();
  const onNewApplicant = vi.fn();
  const onSubmitToPortal = vi.fn(async () => undefined);
  const utils = render(
    <Dashboard
      api={new MockApiClient()}
      capabilities={{ desktop: false }}
      onAction={onAction}
      onNewApplicant={onNewApplicant}
      onSubmitToPortal={onSubmitToPortal}
      {...props}
    />,
  );
  return { user, onAction, onNewApplicant, onSubmitToPortal, ...utils };
}

const desktop = (loggedIn = true, portal = samplePortal(loggedIn ? "ready" : "logged_out")): Partial<DashboardProps> & { portal: ReturnType<typeof samplePortal> } => ({
  capabilities: { desktop: true },
  portal,
  locations: testLocations,
});

const loaded = () => screen.findByRole("tablist", { name: "Stage" });
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));
const openTab = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(tabs().getByRole("tab", { name }));
const rows = () => within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row").slice(1);

// AC 9: Needs fix first then the four stages as "name (count)", no All tab; Needs fix selected on open.
describe("stage tabs", () => {
  it("shows Needs fix first, then every stage, as name (count), with no All tab", async () => {
    setup();
    await loaded();
    expect(tabs().getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Needs fix (8)",
      "Preparing (7)",
      "Ready to submit (2)",
      "Submitted (6)",
      "Paid (7)",
      "Approved (2)",
      "Published (2)",
      "History (0)",
    ]);
  });

  it("opens on Needs fix, showing only those applicants", async () => {
    setup();
    await loaded();
    expect(tabs().getByRole("tab", { name: "Needs fix (8)" })).toHaveAttribute("aria-selected", "true");
    expect(rows()).toHaveLength(8);
  });

  it("filters the list to the selected stage", async () => {
    const { user } = setup();
    await loaded();
    await openTab(user, "Submitted (6)");
    expect(tabs().getByRole("tab", { name: "Submitted (6)" })).toHaveAttribute("aria-selected", "true");
    expect(rows()).toHaveLength(6);
    await openTab(user, "Paid (7)");
    expect(rows()).toHaveLength(7);
  });

  it("moves between tabs with the arrow keys", async () => {
    const { user } = setup();
    await loaded();
    tabs().getByRole("tab", { name: "Needs fix (8)" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(tabs().getByRole("tab", { name: "Preparing (7)" })).toHaveFocus();
    expect(rows()).toHaveLength(7);
  });
});

// AC 10: Needs fix rows show their reason and fix action; no separate Needs attention panel.
describe("needs fix rows", () => {
  it("show the reason under the name and the fix action", async () => {
    const { user, onAction } = setup(desktop());
    await loaded();
    const row = screen.getByRole("row", { name: /HARSHADA MILIND KORGAONKAR/ });
    expect(within(row).getByText("Address is 112 characters; the portal allows 100.")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Edit details" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.objectContaining({ id: "ap-21" }));
  });

  it("have no separate Needs attention panel", async () => {
    setup();
    await loaded();
    expect(screen.queryByRole("region", { name: /need fixing|Needs attention/ })).not.toBeInTheDocument();
  });
});

// Spec 0009: editing until the portal has the application.
describe("editing from the dashboard", () => {
  it("offers Edit on Needs fix rows before the portal has them, not after or while unsure", async () => {
    const { user, onAction } = setup(desktop());
    await loaded();
    const scan = screen.getByRole("row", { name: /MANGESH SHANKAR TAWDE/ });
    await user.click(within(scan).getByRole("button", { name: "Edit" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.objectContaining({ id: "ap-20" }));
    expect(within(screen.getByRole("row", { name: /HARSHADA MILIND KORGAONKAR/ })).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument(); // its fix is Edit details
    expect(within(screen.getByRole("row", { name: /SADIQ HUSAIN PATEL/ })).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument(); // check portal first
  });

  it("offers Edit on Ready to submit rows, and none on Submitted", async () => {
    const { user, onAction } = setup(desktop());
    await loaded();
    await openTab(user, "Ready to submit (2)");
    const rows = screen.getAllByRole("row").slice(1);
    for (const row of rows) expect(within(row).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    await user.click(within(rows[0]!).getByRole("button", { name: "Edit" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.anything());
    await openTab(user, "Submitted (6)");
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("opens any applicant from its names", async () => {
    const { user } = setup(desktop());
    await loaded();
    await openTab(user, "Submitted (6)");
    const link = within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("link");
    expect(link).toHaveAttribute("href", "#/applicants/ap-10");
  });
});

// Spec 0010: changing a submitted application.
describe("changing a submitted application", () => {
  it("Change asks first, then moves it to Ready to submit marked Update on portal", async () => {
    const api = new MockApiClient();
    const { user } = setup({ ...desktop(), api });
    await loaded();
    await openTab(user, "Submitted (6)");
    const row = screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ });
    await user.click(within(row).getByRole("button", { name: "Change" }));
    const dialog = screen.getByRole("dialog", { name: "Change RAVI KUMAR VERMA's application?" });
    expect(dialog).toHaveTextContent("The next Submit updates application 2651741652239600444521 on the portal (same ID, all documents uploaded again). Pay isn't available until then.");
    await user.click(within(dialog).getByRole("button", { name: "Change" }));
    expect(await screen.findByText(/RAVI KUMAR VERMA is in (Ready to submit|Preparing), marked Update on portal/)).toBeInTheDocument();
    expect((await api.getApplicant("ap-10")).portalUpdate).toMatchObject({ edited: false });
    expect(tabs().getByRole("tab", { name: /^Submitted \(5\)/ })).toBeInTheDocument();
  });

  it("Keep it as submitted changes nothing", async () => {
    const api = new MockApiClient();
    const { user } = setup({ ...desktop(), api });
    await loaded();
    await openTab(user, "Submitted (6)");
    await user.click(within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: "Keep it as submitted" }));
    expect((await api.getApplicant("ap-10")).stage).toBe("submitted");
  });

  it("a waiting change shows Update on portal and can be cancelled until edited", async () => {
    const api = new MockApiClient();
    await api.changeApplication("ap-10");
    const { user } = setup({ ...desktop(), api });
    await loaded();
    const stage = (await api.getApplicant("ap-10")).stage === "preparing" ? "Preparing" : "Ready to submit";
    await openTab(user, new RegExp(`^${stage}`) as unknown as string);
    const row = screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ });
    expect(within(row).getByText("Update on portal")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Cancel change" }));
    expect(await screen.findByText("RAVI KUMAR VERMA is back in Submitted; nothing was changed on the portal.")).toBeInTheDocument();
    expect((await api.getApplicant("ap-10")).stage).toBe("submitted");
  });
});

// AC 11: website hides desktop-only actions and explains in place.
describe("website vs desktop", () => {
  it("on the website, hides submit, pay and link folder, and shows where to do them", async () => {
    const { user } = setup({ capabilities: { desktop: false } });
    await loaded();
    expect(screen.getAllByText("In the desktop app").length).toBeGreaterThan(0); // fix actions like Replace scan
    await openTab(user, "Ready to submit (2)");
    expect(screen.queryByRole("checkbox", { name: /for submission/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Portal session" })).not.toBeInTheDocument();
    await openTab(user, "Preparing (7)");
    expect(screen.queryByRole("button", { name: "Link folder" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Link folder in the desktop app").length).toBeGreaterThan(0);
    await openTab(user, "Submitted (6)");
    expect(screen.queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
  });

  it("on the desktop, offers Pay on submitted rows and the portal session strip", async () => {
    const { user, onAction } = setup(desktop(false));
    await loaded();
    await openTab(user, "Submitted (6)");
    const ravi = screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ });
    await user.click(within(ravi).getByRole("button", { name: "Pay" }));
    expect(onAction).toHaveBeenCalledWith("pay", expect.objectContaining({ id: "ap-10" }));
    expect(within(screen.getByRole("region", { name: "Aaple Sarkar" })).getByText("Not logged in to Aaple Sarkar")).toBeInTheDocument();
  });

  it("shows progress on the desktop while a submission is running, with Watch and Stop", async () => {
    const props = desktop(true);
    props.portal.setRun({ batchId: "b", total: 12, progress: { index: 7, total: 12, applicantId: "ap-08", step: "upload" }, name: "ROHIT PATIL", stopping: false, paused: false });
    const { user } = setup(props);
    await loaded();
    const strip = within(screen.getByRole("region", { name: "Aaple Sarkar" }));
    expect(strip.getByText("Submitting 7 of 12 · ROHIT PATIL · Uploading documents")).toBeInTheDocument();
    await user.click(strip.getByRole("button", { name: "Watch" }));
    expect(props.portal.calls).toContainEqual(["show"]);
    expect(strip.getByRole("button", { name: "Hide" })).toBeInTheDocument();
    await user.click(strip.getByRole("button", { name: "Stop" }));
    expect(props.portal.calls).toContainEqual(["stop"]);
  });

  it("has no approval tick and no Ready to pay panel", async () => {
    const { user } = setup(desktop());
    await loaded();
    await openTab(user, "Submitted (6)");
    expect(screen.queryByRole("checkbox", { name: /^Approve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ready to pay" })).not.toBeInTheDocument();
  });
});

// AC 13: Submit to portal.
describe("submit to portal", () => {
  it("shows Submit to portal (n) once applicants are ticked, and Clear removes the selection", async () => {
    const { user } = setup(desktop());
    await loaded();
    await openTab(user, "Ready to submit (2)");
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
    await openTab(user, "Ready to submit (2)");
    await user.click(screen.getByRole("checkbox", { name: "Select all ready to submit" }));
    expect(screen.getByRole("button", { name: "Submit to portal (2)" })).toBeInTheDocument();
  });

  it("asks for confirmation, and for any missing district/taluka/village, before submitting", async () => {
    const { user, onSubmitToPortal } = setup(desktop(true));
    await loaded();
    await openTab(user, "Ready to submit (2)");
    await user.click(screen.getByRole("checkbox", { name: "Select all ready to submit" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (2)" }));
    const dialog = within(screen.getByRole("dialog", { name: "Submit 2 applicants to the portal?" }));
    expect(dialog.getByText("ROHIT SANJAY PATIL")).toBeInTheDocument();
    // ap-09 has no location yet: Submit waits until it's chosen.
    expect(await dialog.findByText("Choose the district, taluka and village to submit.")).toBeInTheDocument();
    const submit = dialog.getByRole("button", { name: "Submit 2 to portal" });
    expect(submit).toBeDisabled();
    await user.click(dialog.getByRole("combobox", { name: "District" }));
    await user.click(await screen.findByRole("option", { name: "Thane" }));
    await user.click(dialog.getByRole("combobox", { name: "Taluka" }));
    await user.click(await screen.findByRole("option", { name: "Kalyan" }));
    await user.click(dialog.getByRole("combobox", { name: "Village" }));
    await user.click(await screen.findByRole("option", { name: "Titwala" }));
    await waitFor(() => expect(submit).toBeEnabled());
    expect(onSubmitToPortal).not.toHaveBeenCalled();
    await user.click(submit);
    await waitFor(() => expect(onSubmitToPortal).toHaveBeenCalled());
    const [applicants, chosen] = onSubmitToPortal.mock.calls[0] as unknown as [Array<{ id: string }>, Record<string, unknown>];
    expect(applicants.map((a) => a.id)).toEqual(["ap-08", "ap-09"]);
    expect(chosen).toEqual({ "ap-09": { district: { id: "517", name: "Thane" }, taluka: { id: "4202", name: "Kalyan" }, village: { id: "4", name: "Titwala" } } });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("cancelling the confirmation submits nothing and keeps the selection", async () => {
    const { user, onSubmitToPortal } = setup(desktop(true));
    await loaded();
    await openTab(user, "Ready to submit (2)");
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
    await openTab(user, "Ready to submit (2)");
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Submit 1 to portal" })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Log in" }));
    expect(props.portal.calls).toContainEqual(["login"]);
  });

  it("can't be confirmed until the Portal account details are in Settings", async () => {
    const api = new MockApiClient();
    api.backend.portalAccount = undefined;
    const { user } = setup({ ...desktop(true), api });
    await loaded();
    await openTab(user, "Ready to submit (2)");
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByText("Add the portal account details in Settings first.")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Submit 1 to portal" })).toBeDisabled();
  });

  it("shows a message from a failed start in the dialog", async () => {
    const props = { ...desktop(true), onSubmitToPortal: vi.fn(async () => Promise.reject(new Error("Couldn't name the batch."))) };
    const { user } = setup(props);
    await loaded();
    await openTab(user, "Ready to submit (2)");
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    const dialog = within(screen.getByRole("dialog"));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Submit 1 to portal" })).toBeEnabled());
    await user.click(dialog.getByRole("button", { name: "Submit 1 to portal" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Couldn't name the batch.");
  });
});

describe("after submitting (desktop)", () => {
  it("offers What happened on submission problems and Open on portal for submitted applicants", async () => {
    const onSecondary = vi.fn();
    const { user } = setup({ ...desktop(true), onSecondary });
    await loaded();
    const swati = screen.getByRole("row", { name: /SWATI ANIL BHOSALE/ });
    await user.click(within(swati).getByRole("button", { name: "What happened" }));
    expect(onSecondary).toHaveBeenCalledWith("what_happened", expect.objectContaining({ id: "ap-23" }));
    await openTab(user, "Submitted (6)");
    const ravi = screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ });
    await user.click(within(ravi).getByRole("button", { name: "Open on portal" }));
    expect(onSecondary).toHaveBeenCalledWith("open_on_portal", expect.objectContaining({ id: "ap-10" }));
  });

  it("offers Check portal for one that may have been created", async () => {
    const { user, onAction } = setup(desktop(true));
    await loaded();
    const sadiq = screen.getByRole("row", { name: /SADIQ HUSAIN PATEL/ });
    expect(within(sadiq).getByText("May have been created on the portal; check before retrying.")).toBeInTheDocument();
    await user.click(within(sadiq).getByRole("button", { name: "Check portal" }));
    expect(onAction).toHaveBeenCalledWith("check_portal", expect.objectContaining({ id: "ap-26" }));
  });
});

// Spec 0001 rev. 4, AC 15: Preparing rows show the checklist with a status and action per item.
describe("preparing checklist", () => {
  const checklistOf = (name: RegExp) => within(within(screen.getByRole("row", { name })).getByRole("list", { name: "Preparing checklist" }));

  it("shows details, form and documents for a form generated here", async () => {
    const { user, onAction } = setup(desktop());
    await loaded();
    await openTab(user, "Preparing (7)");
    const list = checklistOf(/PRIYANKA MAHESH KULKARNI/);
    expect(list.getAllByRole("listitem").map((li) => li.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "Details: Complete Edit", // spec 0009
      "Application form: Not generated Generate form",
      "Documents: No folder linked Link folder",
    ]);
    await user.click(list.getByRole("button", { name: "Generate form" }));
    expect(onAction).toHaveBeenCalledWith("generate_form", expect.objectContaining({ id: "ap-01" }));
  });

  it("leaves out the form item for handwritten forms, and offers Edit details when details are missing", async () => {
    const { user, onAction } = setup(desktop());
    await loaded();
    await openTab(user, "Preparing (7)");
    const list = checklistOf(/MOHD IQBAL ANSARI/);
    expect(list.queryByText(/Application form/)).not.toBeInTheDocument();
    expect(list.getByText("2 missing")).toBeInTheDocument();
    await user.click(list.getByRole("button", { name: "Edit details" }));
    expect(onAction).toHaveBeenCalledWith("edit_details", expect.objectContaining({ id: "ap-02" }));
  });

  it("shows document progress once a folder is linked", async () => {
    const { user } = setup(desktop());
    await loaded();
    await openTab(user, "Preparing (7)");
    const list = checklistOf(/JOSEPH ANTHONY D SOUZA/);
    expect(list.getByText("3 of 5 checked")).toBeInTheDocument();
    expect(list.getByRole("button", { name: "See what's missing" })).toBeInTheDocument();
  });

  it("on the website, keeps form generation but sends folder linking to the desktop app", async () => {
    const { user } = setup();
    await loaded();
    await openTab(user, "Preparing (7)");
    const list = checklistOf(/PRIYANKA MAHESH KULKARNI/);
    expect(list.getByRole("button", { name: "Generate form" })).toBeInTheDocument();
    expect(list.getByText("Link folder in the desktop app")).toBeInTheDocument();
  });
});

// Spec 0002 AC 13: returning from the applicant page opens the applicant's tab with the confirmation.
describe("returning from the applicant page", () => {
  it("opens the tab the saved applicant is in and shows the message", async () => {
    setup({ returnedFrom: { applicantId: "ap-02", message: "Saved MOHAMMED IQBAL ABDUL ANSARI. 2 details still missing." } });
    await loaded();
    expect(tabs().getByRole("tab", { name: "Preparing (7)" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Saved MOHAMMED IQBAL ABDUL ANSARI. 2 details still missing.");
  });

  it("opens as usual if the applicant isn't found", async () => {
    setup({ returnedFrom: { applicantId: "gone", message: "Saved." } });
    await loaded();
    expect(tabs().getByRole("tab", { name: "Needs fix (8)" })).toHaveAttribute("aria-selected", "true");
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
    // The Owner's archived count (spec 0011) is a separate call; count the main list's.
    await waitFor(() => expect(spy.mock.calls.filter(([options]) => !options?.archived)).toHaveLength(2));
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
  it("scopes the tabs and list to the selected batch, opening on its first stage with applicants", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    expect(tabs().getByRole("tab", { name: "Needs fix (0)" })).toHaveAttribute("aria-selected", "false");
    expect(tabs().getByRole("tab", { name: "Paid (7)" })).toHaveAttribute("aria-selected", "true");
    expect(rows()).toHaveLength(7);
  });

  // Spec 0022 AC 9-12.
  const searchbox = () => screen.getByRole("searchbox", { name: "Search name, Sr. No. or number" });
  const scopeButton = (name: string) => within(screen.getByRole("group", { name: "Search in" })).getByRole("button", { name });

  it("searches only the open tab, and offers the matches in other stages", async () => {
    const { user } = setup();
    await loaded();
    expect(scopeButton("Needs fix only")).toHaveAttribute("aria-pressed", "true");
    expect(searchbox()).toHaveAttribute("placeholder", "Search in Needs fix");
    await user.type(searchbox(), "verma"); // a Submitted applicant, while the Needs fix tab is open
    expect(screen.queryByRole("table", { name: "Applicants" })).not.toBeInTheDocument();
    expect(screen.getByText("0 found in Needs fix")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "1 more in other stages. Show all" }));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText("1 found in all stages")).toBeInTheDocument();
    expect(scopeButton("All stages")).toHaveAttribute("aria-pressed", "true");
    expect(scopeButton("All stages")).toHaveFocus();
    expect(screen.queryByRole("button", { name: /more in other stages/ })).not.toBeInTheDocument();
  });

  it("searches every stage with All stages; clicking a tab searches that tab, keeping the text", async () => {
    const { user } = setup();
    await loaded();
    scopeButton("All stages").focus();
    await user.keyboard("{Enter}");
    expect(searchbox()).toHaveAttribute("placeholder", "Search all stages");
    expect(rows()).toHaveLength(8); // nothing typed: still the tab
    await user.type(searchbox(), "26521 41882");
    expect(rows()).toHaveLength(1);
    await user.clear(searchbox());
    await user.type(searchbox(), "verma");
    await openTab(user, "Submitted (6)");
    expect(searchbox()).toHaveValue("verma");
    expect(scopeButton("Submitted only")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 found in Submitted")).toBeInTheDocument();
    await user.clear(searchbox());
    expect(rows()).toHaveLength(6);
  });

  it("counts matches elsewhere only inside the selected batch", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" })); // all Paid
    await user.type(searchbox(), "verma");
    expect(screen.queryByRole("button", { name: /more in other stages/ })).not.toBeInTheDocument();
  });

  it("says an empty tab is empty, without offering to clear filters", async () => {
    const { user } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    await openTab(user, "Needs fix (0)");
    expect(screen.getByText("Nothing in Needs fix.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear search and filters" })).not.toBeInTheDocument();
  });

  it("starts a new applicant from the header", async () => {
    const { user, onNewApplicant } = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "New applicant" }));
    expect(onNewApplicant).toHaveBeenCalled();
  });
});
