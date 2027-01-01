import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";
import { filedAgainLine } from "./FiledAgain";
import { LinkedFoldersContext } from "../documents/adapter";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

// Spec 0025. ap-r1 (FARHAN ABDUL QURESHI) is the sample applicant DGPS rejected.
const OLD = "2651741652239600442097";
function setup({ desktop = true, ...props }: Partial<DashboardProps> & { desktop?: boolean } = {}, backend = new MockBackend()) {
  const api = new MockApiClient({ backend });
  const user = userEvent.setup();
  const onAction = vi.fn();
  const folders = new Map([["ap-r1", { applicantId: "ap-r1", folder: "/Customers/FARHAN" }]]);
  render(
    <LinkedFoldersContext.Provider value={desktop ? folders : undefined}>
      <Dashboard
        api={api}
        capabilities={{ desktop }}
        {...(desktop ? { portal: samplePortal("ready"), locations: testLocations } : {})}
        onAction={onAction}
        onNewApplicant={() => {}}
        onSubmitToPortal={async () => {}}
        {...props}
      />
    </LinkedFoldersContext.Provider>,
  );
  return { user, onAction, api, backend };
}
/** Sample data in which it was filed again already. */
async function filedAgain() {
  const backend = new MockBackend();
  await new MockApiClient({ backend }).fileAgain("ap-r1");
  return backend;
}
const row = () => screen.getByRole("row", { name: /FARHAN ABDUL QURESHI/ });
const button = (name: string) => within(row()).getByRole("button", { name });
const tab = (name: RegExp) => within(screen.getByRole("tablist", { name: "Stage" })).getByRole("tab", { name });
const dialog = () => within(screen.getByRole("dialog"));

describe("a DGPS rejection in Needs fix", () => {
  it("offers what's needed to put it right (desktop)", async () => {
    const { user, onAction } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    const names = within(row()).getAllByRole("button").map((b) => b.textContent);
    expect(names).toEqual(expect.arrayContaining(["File again", "Edit", "Link folder again", "View documents", "View on DGPS", "Archive"]));
    await user.click(button("Link folder again"));
    await user.click(button("Edit"));
    await user.click(button("View on DGPS"));
    expect(onAction.mock.calls.map(([kind]) => kind)).toEqual(["relink_folder", "edit_details", "view_on_dgps"]);
  });

  it("on the website: File again and Edit, nothing about folders", async () => {
    setup({ desktop: false });
    await screen.findByRole("tablist", { name: "Stage" });
    expect(button("File again")).toBeEnabled();
    expect(button("Edit")).toBeInTheDocument();
    expect(within(row()).queryByRole("button", { name: /folder|documents/i })).not.toBeInTheDocument();
  });
});

describe("File again", () => {
  it("says it's a new application with a new fee, warns about unchanged documents, and moves it to Ready to submit", async () => {
    const { user } = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(button("File again"));
    expect(screen.getByRole("dialog")).toHaveTextContent(`DGPS rejected application ${OLD}: affidavit name doesn't match the ID proof.`);
    expect(screen.getByRole("dialog")).toHaveTextContent("new application, with a new ID and a new ₹500 fee");
    expect(await dialog().findByText("The documents haven't changed since the rejected application. DGPS would probably reject them again.")).toBeInTheDocument();
    await user.click(dialog().getByRole("button", { name: "File again anyway" }));
    expect(await screen.findByText("FARHAN ABDUL KURESHI is in Ready to submit as a new application.")).toBeInTheDocument();

    await user.click(tab(/^Ready to submit/));
    expect(within(row()).getByRole("link", { name: "Filed again" })).toHaveAttribute("href", "#/applicants/ap-r1");
    // The year shows once it's no longer this year.
    expect(row()).toHaveTextContent(/Rejected 10 Dec( 2026)?: affidavit name doesn't match the ID proof\./);
    expect(row()).toHaveTextContent("Not yet");
  });

  it("without the warning once the documents changed", async () => {
    const backend = new MockBackend();
    const a = backend.applicants.find((x) => x.id === "ap-r1")!;
    a.documents!.report!.contents = "2".repeat(64);
    const { user } = setup({}, backend);
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(button("File again"));
    expect(await dialog().findByRole("button", { name: "File again" })).toBeEnabled();
    expect(dialog().queryByRole("status")).not.toBeInTheDocument();
  });

  it("asks to check the documents when the app can't tell", async () => {
    const backend = new MockBackend();
    delete backend.applicants.find((x) => x.id === "ap-r1")!.filedDocuments;
    const { user } = setup({}, backend);
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(button("File again"));
    expect(await dialog().findByText("Check that the documents are fixed before filing again.")).toBeInTheDocument();
  });

  it("lists what isn't in order, and can't be pressed", async () => {
    const backend = new MockBackend();
    const report = backend.applicants.find((x) => x.id === "ap-r1")!.documents!.report!;
    report.slots = report.slots.filter((s) => s !== "photo");
    const { user, onAction } = setup({}, backend);
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(button("File again"));
    expect(await dialog().findByText("Put this right first:")).toBeInTheDocument();
    expect(dialog().getByText(/^No photo/)).toBeInTheDocument();
    expect(dialog().getByRole("button", { name: "File again" })).toBeDisabled();
    await user.click(dialog().getByRole("button", { name: "View documents" }));
    expect(onAction).toHaveBeenCalledWith("view_documents", expect.objectContaining({ id: "ap-r1" }));
  });

  it("the Submit window says how many are filed again", async () => {
    const { user } = setup({}, await filedAgain());
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tab(/^Ready to submit/));
    await user.click(await screen.findByRole("checkbox", { name: /Select FARHAN/ }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("This one is filed again after a DGPS rejection: a new application, with a new ID and a new ₹500 fee.");
    expect(dialog().getByText("Filed again")).toBeInTheDocument();
  });

  it("searching the rejected application's ID finds the row", async () => {
    const { user } = setup({}, await filedAgain());
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tab(/^Ready to submit/));
    await user.type(screen.getByRole("searchbox"), OLD);
    expect(row()).toBeInTheDocument();
  });
});

describe("the line under the tag", () => {
  const filedAgain = { count: 1, rejectedAt: "2026-12-17T08:00:00.000Z", reason: "Your application is in rejected due to Document not seen properly and readable.", applicationIds: ["1"] };
  it("fits the stage", () => {
    expect(filedAgainLine({ id: "a", stage: "ready_to_submit", filedAgain })).toMatch(/^Rejected 17 Dec.*: Document not seen properly and readable\.$/);
    expect(filedAgainLine({ id: "a", stage: "submitted", filedAgain })).toBe("New application: ₹500 to pay.");
    expect(filedAgainLine({ id: "a", stage: "paid", filedAgain })).toBeUndefined();
    expect(filedAgainLine({ id: "a", stage: "submitted" })).toBeUndefined();
  });
});
