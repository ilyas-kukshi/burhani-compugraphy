import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import type { ApplicantDetails } from "@bc/contracts";
import { formFingerprint, reportFromView } from "@bc/core";
import { DocumentsPage } from "./DocumentsPage";
import { completeView, fakeDocuments } from "./testing";

const details: ApplicantDetails = {
  source: "generated_form",
  oldName: { first: "ANITA", middle: "SURESH", last: "DESAI" },
  newName: { first: "ANITA", middle: "SURESH", last: "PATIL" },
  reason: "DUE TO MARRIAGE",
  address: "12 SHANTI NAGAR, THANE",
  pincode: "400601",
  formMobile: "",
  minor: false,
  location: {},
};

async function setup(view: (id: string) => ReturnType<typeof completeView> | undefined, { linkTo }: { linkTo?: (id: string) => ReturnType<typeof completeView> } = {}) {
  const api = new MockApiClient({ backend: new MockBackend({ data: "empty" }) });
  const created = await api.createApplicant(details);
  await api.markFormGenerated(created.id, formFingerprint(created.details));
  const v = view(created.id);
  if (v) await api.reportDocuments(created.id, reportFromView(v));
  const documents = fakeDocuments({ [created.id]: v }, linkTo ? { linkTo } : {});
  const user = userEvent.setup();
  render(<DocumentsPage api={api} applicantId={created.id} documents={documents} onBack={() => {}} />);
  await screen.findByRole("heading", { name: "Documents for ANITA SURESH PATIL" });
  return { api, documents, id: created.id, user };
}

const row = (name: RegExp | string) => within(screen.getByRole("list", { name: "Document checks" })).getByText(name).closest("li")!;

// Spec 0004 AC 13 (screens)
describe("See what's missing", () => {
  it("lists each check with its files and prepared sizes; no legal document needs confirming", async () => {
    await setup((id) => completeView(id));
    expect(row("Photo")).toHaveTextContent("photo.jpg → 160×210, 14 KB");
    expect(row("Address proof")).toHaveTextContent("801 KB (was 2.4 MB)");
    expect(row(/No legal document/)).toHaveAttribute("data-status", "warning");
    expect(screen.getByRole("status")).toHaveTextContent("1 thing to sort out before this applicant is ready to submit.");
  });

  it("records a confirmed warning with who confirmed it, and the applicant becomes ready", async () => {
    const { user } = await setup((id) => completeView(id));
    await user.click(within(row(/No legal document/)).getByRole("button", { name: "Confirm anyway" }));
    expect(await screen.findByText("Confirmed by Owner.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Everything's in order. This applicant is ready to submit.");
    expect(screen.getByText("Stage: Ready to submit")).toBeInTheDocument();
  });

  it("shows unknown files and files that couldn't be prepared, with what to do", async () => {
    await setup((id) =>
      completeView(id, {
        problems: [{ file: "IMG_2041.jpg", message: "IMG_2041.jpg isn't a name the app knows. Rename it to the slot it's for." }],
        slots: [...completeView(id).slots, { slot: "legal:affidavit", files: ["legal-affidavit.pdf"], problem: "legal-affidavit.pdf is 2.3 MB, over the portal's 1 MB." }],
      }),
    );
    expect(row("Unknown file")).toHaveTextContent("Rename it to the slot it's for.");
    expect(row(/over the portal's 1 MB/)).toHaveAttribute("data-status", "problem");
  });

  it("lets the operator decide an unclear signature, looking at the crop", async () => {
    const { user } = await setup((id) =>
      completeView(id, { signatures: { scan: "0123456789abcdef0123456789abcdef", boxes: { old_name: { result: "signed", ink: 0.02 }, new_name: { result: "unclear", ink: 0.003 } } } }),
    );
    expect(row(/isn't clear here/)).toHaveAttribute("data-status", "decide");
    await user.click(screen.getByRole("button", { name: "Check signatures" }));
    const dialog = screen.getByRole("dialog", { name: "Signatures on the application form" });
    expect(await within(dialog).findByRole("img", { name: "Signature in the new name, cropped from the scan" })).toBeInTheDocument();
    const newName = within(dialog).getByRole("heading", { name: /Signature in the new name/ }).closest("li")!;
    await user.click(within(newName).getByRole("button", { name: "Signed" }));
    expect(await screen.findByText("Marked signed by Owner.")).toBeInTheDocument();
  });

  it("offers Link folder when nothing is linked here, and shows the folder once linked", async () => {
    const { user, documents, id } = await setup(() => undefined, { linkTo: (i) => completeView(i) });
    expect(screen.getByText("No documents folder is linked yet.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Link folder" }));
    expect(documents.calls).toEqual([`link:${id}`]);
    expect(await screen.findByText("/Users/ilyas/Customers/Anita Patil")).toBeInTheDocument();
  });

  it("says when the folder can't be found, offering Link folder again", async () => {
    await setup((id) => ({ ...completeView(id), found: false, slots: [], problems: [] }));
    expect(screen.getByText(/Can't find the documents folder/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Link folder again" })).toBeInTheDocument();
  });

  it("updates when the folder changes", async () => {
    const { documents, id } = await setup((i) => completeView(i));
    documents.set(id, completeView(id, { slots: completeView(id).slots.filter((s) => s.slot !== "photo") }));
    expect(await screen.findByText("No photo. Add photo.jpg.")).toBeInTheDocument();
  });

  it("opens the folder and the prepared copies", async () => {
    const { user, documents, id } = await setup((i) => completeView(i));
    await user.click(screen.getByRole("button", { name: "Open folder" }));
    await user.click(within(row("Photo")).getByRole("button", { name: "View" }));
    expect(documents.calls).toEqual([`open:${id}`, `view:${id}:photo`]);
  });
});
