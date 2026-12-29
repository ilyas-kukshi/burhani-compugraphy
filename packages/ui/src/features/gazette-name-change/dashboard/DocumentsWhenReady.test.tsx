import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient } from "@bc/api-client";
import type { DocumentReport, LinkedFolder } from "@bc/contracts";
import { LinkedFoldersContext } from "../documents/adapter";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";
import { Dashboard } from "./Dashboard";

// Spec 0021. ap-08 and ap-09 are the sample applicants in Ready to submit.
const good: DocumentReport = { folderFound: true, slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"], fileProblems: 0 };
const noPhoto = { ...good, slots: good.slots.filter((s) => s !== "photo") };
const gone: DocumentReport = { folderFound: false, slots: [], fileProblems: 0 };
const link = (applicantId: string): LinkedFolder => ({ applicantId, folder: `D:\\scanner\\FOLDER ${applicantId}`, checkedAt: "2026-12-24T09:00:00.000Z" });

async function open({ desktop = true, linked = ["ap-08", "ap-09"], api = new MockApiClient() } = {}) {
  const user = userEvent.setup();
  const onAction = vi.fn();
  const onSubmit = vi.fn(async () => undefined);
  const onLinkFolder = vi.fn(async () => undefined);
  let changed: (id: string) => void = () => undefined;
  const onApplicantChanged = (l: (id: string) => void) => {
    changed = l;
    return () => undefined;
  };
  const ui = (ids: string[]) => (
    <LinkedFoldersContext.Provider value={desktop ? new Map(ids.map((id) => [id, link(id)])) : undefined}>
      <Dashboard
        api={api}
        capabilities={{ desktop }}
        {...(desktop ? { portal, onApplicantChanged, onLinkFolder } : {})}
        locations={testLocations}
        onAction={onAction}
        onNewApplicant={() => undefined}
        onSubmitToPortal={onSubmit}
      />
    </LinkedFoldersContext.Provider>
  );
  const portal = samplePortal("ready");
  const view = render(ui(linked));
  await user.click(await screen.findByRole("tab", { name: /^Ready to submit/ }));
  const report = async (id: string, r: DocumentReport) => {
    await api.reportDocuments(id, r);
    act(() => changed(id));
  };
  return { user, api, onAction, onSubmit, onLinkFolder, report, relink: (ids: string[]) => view.rerender(ui(ids)), unmount: view.unmount };
}
const notice = () => screen.findByText(/moved back to Preparing|moved to Needs fix/);

beforeEach(() => sessionStorage.clear());

describe("rows in Ready to submit", () => {
  it("show the documents, folder name, full path on hover, and time checked (AC 1)", async () => {
    await open();
    expect(screen.getAllByText("5 documents ready to upload")).toHaveLength(2);
    const name = screen.getByText("FOLDER ap-08");
    expect(name.parentElement).toHaveAttribute("title", "D:\\scanner\\FOLDER ap-08");
    expect(name.parentElement).toHaveTextContent(/checked 24 Dec, \d\d:\d\d/);
  });
  it("open the documents page (AC 3)", async () => {
    const { user, onAction } = await open();
    await user.click(screen.getAllByRole("button", { name: "View documents" })[0]!);
    expect(onAction).toHaveBeenCalledWith("view_documents", expect.objectContaining({ stage: "ready_to_submit" }));
  });
  it("say when the folder is linked elsewhere, with Link here (AC 8)", async () => {
    const { user, onAction } = await open({ linked: ["ap-08"] });
    expect(screen.getByText("Linked on another computer. Can't be submitted from this one.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Link here" }));
    expect(onAction).toHaveBeenCalledWith("link_folder", expect.objectContaining({ id: "ap-09" }));
  });
  it("show only the documents on the website (AC 10)", async () => {
    await open({ desktop: false });
    expect(screen.getAllByText("5 documents ready to upload")).toHaveLength(2);
    expect(screen.queryByText(/FOLDER|another computer/)).toBeNull();
    expect(screen.queryByRole("button", { name: /View documents|Link here/ })).toBeNull();
  });
});

describe("a change that breaks something", () => {
  it("gives a message and a note on the row, gone when it's in order again (AC 4)", async () => {
    const { user, report, onAction } = await open();
    await report("ap-08", noPhoto);
    const message = await notice();
    expect(message).toHaveTextContent("moved back to Preparing: No photo. Add photo.jpg.");
    await user.click(within(message.closest("li")!).getByRole("button", { name: "View documents" }));
    expect(onAction).toHaveBeenCalledWith("view_documents", expect.objectContaining({ id: "ap-08" }));
    await user.click(screen.getByRole("tab", { name: /^Preparing/ }));
    expect(screen.getByText("Moved back from Ready to submit. No photo. Add photo.jpg.")).toBeInTheDocument();
    await report("ap-08", good);
    await waitFor(() => expect(screen.queryByText(/[Mm]oved back/)).toBeNull());
  });
  it("shows it when it happened before the app was opened (AC 5)", async () => {
    const api = new MockApiClient();
    await api.reportDocuments("ap-08", noPhoto);
    await open({ api });
    expect(await notice()).toBeInTheDocument();
  });
  it("offers Link folder again when the folder is gone (AC 6)", async () => {
    const { user, report, onAction } = await open();
    await report("ap-08", gone);
    const message = await notice();
    expect(message).toHaveTextContent("moved to Needs fix: Can't find the documents folder.");
    await user.click(within(message.closest("li")!).getByRole("button", { name: "Link folder again" }));
    expect(onAction).toHaveBeenCalledWith("relink_folder", expect.objectContaining({ id: "ap-08" }));
  });
  it("stays dismissed after leaving the page, until the reason changes; the row keeps its note (AC 7)", async () => {
    const first = await open();
    await first.report("ap-08", noPhoto);
    await notice();
    await first.user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/moved back to Preparing/)).toBeNull();
    first.unmount();
    const { user, report } = await open({ api: first.api });
    expect(screen.queryByText(/moved back to Preparing/)).toBeNull();
    await user.click(screen.getByRole("tab", { name: /^Preparing/ }));
    expect(screen.getByText(/^Moved back from Ready to submit/)).toBeInTheDocument();
    await report("ap-08", { ...good, fileProblems: 1 });
    expect(await notice()).toHaveTextContent("1 file needs fixing.");
  });
});

describe("the Submit window", () => {
  const choose = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("checkbox", { name: "Select all ready to submit" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (2)" }));
    return within(await screen.findByRole("dialog"));
  };
  it("shows each one's documents", async () => {
    const { user } = await open();
    const dialog = await choose(user);
    expect(dialog.getAllByText("5 documents ready to upload")).toHaveLength(2);
    expect(dialog.getByText("FOLDER ap-08")).toBeInTheDocument();
  });
  it("waits for Leave out, then sends only the rest (AC 8)", async () => {
    const { user, onSubmit } = await open({ linked: ["ap-08"] });
    const dialog = await choose(user);
    expect(dialog.getByRole("button", { name: "Submit 2 to portal" })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Leave out" }));
    const submit = dialog.getByRole("button", { name: "Submit 1 to portal" });
    await waitFor(() => expect(submit).toBeEnabled());
    expect(dialog.queryByText(/No longer ready/)).toBeNull();
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledWith([expect.objectContaining({ id: "ap-08" })], {});
  });
  it("links the folder without leaving the window (AC 8)", async () => {
    const { user, onLinkFolder, relink } = await open({ linked: ["ap-08"] });
    const dialog = await choose(user);
    await user.click(dialog.getByRole("button", { name: "Link here" }));
    expect(onLinkFolder).toHaveBeenCalledWith("ap-09");
    relink(["ap-08", "ap-09"]);
    expect(dialog.queryByRole("button", { name: "Leave out" })).toBeNull();
  });
  it("takes off one that stops being ready, says so, and doesn't send it (AC 9)", async () => {
    const { user, report, onSubmit } = await open();
    const dialog = await choose(user);
    await report("ap-09", noPhoto);
    expect(await dialog.findByText(/^No longer ready to submit, so taken off the list/)).toBeInTheDocument();
    const submit = dialog.getByRole("button", { name: "Submit 1 to portal" });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledWith([expect.objectContaining({ id: "ap-08" })], {});
  });
});
