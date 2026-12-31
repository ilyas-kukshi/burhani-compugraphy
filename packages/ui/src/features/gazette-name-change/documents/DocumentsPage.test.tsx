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

async function setup(
  view: (id: string) => ReturnType<typeof completeView> | undefined,
  { linkTo, details: using = details }: { linkTo?: (id: string) => ReturnType<typeof completeView>; details?: ApplicantDetails } = {},
) {
  const api = new MockApiClient({ backend: new MockBackend({ data: "empty" }) });
  const created = await api.createApplicant(using);
  await api.markFormGenerated(created.id, formFingerprint(created.details));
  const v = view(created.id);
  if (v) await api.reportDocuments(created.id, reportFromView(v));
  const documents = fakeDocuments({ [created.id]: v }, linkTo ? { linkTo } : {});
  const user = userEvent.setup();
  render(<DocumentsPage api={api} applicantId={created.id} documents={documents} onBack={() => {}} />);
  await screen.findByRole("heading", { name: `Documents for ${[using.newName.first, using.newName.middle, using.newName.last].join(" ")}` });
  return { api, documents, id: created.id, user };
}

/** A row in the document checks or, since spec 0015, the optional signatures list. */
const row = (name: RegExp | string) => {
  const lists = [screen.getByRole("list", { name: "Document checks" }), ...screen.queryAllByRole("list", { name: "Signatures (optional)" })];
  const found = lists.flatMap((list) => within(list).queryAllByText(name));
  if (found.length !== 1) throw new Error(`Expected one row for ${String(name)}, found ${found.length}.`);
  return found[0]!.closest("li")!;
};

// Spec 0004 AC 13 (screens)
describe("See what's missing", () => {
  it("lists each check with its files and prepared sizes; no legal document is fine when the middle name stays", async () => {
    await setup((id) => completeView(id));
    expect(row("Photo")).toHaveTextContent("photo.jpg → 160×210, 14 KB");
    expect(row("Address proof")).toHaveTextContent("801 KB (was 2.4 MB)");
    expect(screen.queryByText(/No legal document/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Everything's in order. This applicant is ready to submit.");
  });

  it("records a confirmed warning with who confirmed it, and the applicant becomes ready", async () => {
    const { user } = await setup((id) => completeView(id), { details: { ...details, newName: { first: "ANITA", middle: "RAJESH", last: "PATIL" } } });
    expect(screen.getByRole("status")).toHaveTextContent("1 thing to sort out before this applicant is ready to submit.");
    await user.click(within(row(/middle name changes/)).getByRole("button", { name: "Confirm anyway" }));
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
    expect(row("Not uploaded")).toHaveTextContent("Rename it to the slot it's for.");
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

// Spec 0015
describe("every uploaded document, the wedding card and optional signatures", () => {
  const withSlots = (id: string, extra: ReturnType<typeof completeView>["slots"], over: Partial<ReturnType<typeof completeView>> = {}) =>
    completeView(id, { slots: [...completeView(id).slots, ...extra], ...over });

  it("lists the legal documents with their files", async () => {
    await setup((id) =>
      withSlots(id, [
        { slot: "legal:affidavit", files: ["aff-1.jpg", "aff-2.jpg"], prepared: { type: "pdf", bytes: 300_000, pages: 2 } },
        { slot: "legal:marriage-certificate", files: ["mc.jpg"], prepared: { type: "jpg", bytes: 200_000, pages: 1 } },
      ]),
    );
    expect(row("Affidavit")).toHaveTextContent("aff-1.jpg, aff-2.jpg");
    expect(row("Affidavit")).toHaveAttribute("data-status", "ok");
    expect(row("Marriage certificate")).toHaveTextContent("mc.jpg");
  });

  it("says where the wedding card is uploaded", async () => {
    await setup((id) => withSlots(id, [{ slot: "legal:marriage-certificate", files: ["wc.jpg"], prepared: { type: "jpg", bytes: 200_000, pages: 1 } }]));
    expect(row("Wedding card (uploaded as Marriage certificate)")).toHaveTextContent("wc.jpg");
  });

  it("shows signatures as optional: a missing one doesn't hold the applicant back", async () => {
    await setup((id) =>
      withSlots(id, [{ slot: "legal:affidavit", files: ["aff.jpg"], prepared: { type: "jpg", bytes: 200_000, pages: 1 } }], {
        signatures: { scan: "0123456789abcdef0123456789abcdef", boxes: { old_name: { result: "empty", ink: 0 }, new_name: { result: "unclear", ink: 0.003 } } },
      }),
    );
    expect(screen.getByRole("heading", { name: "Signatures (optional)" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Signatures (optional)" })).getByText(/old-name signature is missing/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Everything's in order. This applicant is ready to submit.");
  });
});

// Spec 0026
describe("where each file goes", () => {
  const prepared = { type: "jpg" as const, bytes: 200_000, pages: 1 };
  const slots: ReturnType<typeof completeView>["slots"] = [
    { slot: "address_proof:aadhaar", files: ["adhr.jpg"], prepared },
    { slot: "address_proof:electricity-bill", files: ["ap-electric.jpg"], prepared },
    { slot: "application_form", files: ["form.jpg"], prepared },
    { slot: "photo", files: ["photo.jpg"], prepared },
    { slot: "photo_proof:aadhaar", files: ["adhr.jpg"], prepared },
    { slot: "photo_proof:passport", files: ["pp-passport.jpg"], prepared },
  ];
  const lines = (section: string) => within(row(section)).getAllByRole("listitem").map((l) => l.textContent);

  it("lists every document under its section, saying when a file is used twice", async () => {
    const { user, documents, id } = await setup((i) => completeView(i, { slots }));
    expect(lines("Photo proof")).toEqual([expect.stringMatching(/Aadhaaradhr\.jpg.*also in Address proof/), expect.stringMatching(/Passportpp-passport\.jpg/)]);
    expect(lines("Address proof")).toEqual([expect.stringMatching(/Aadhaaradhr\.jpg.*also in Photo proof/), expect.stringMatching(/Electricity billap-electric\.jpg/)]);
    expect(screen.getByText("5 files go to 6 places on the portal.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Everything's in order.");
    await user.click(within(row("Passport")).getByRole("button", { name: "View" }));
    expect(documents.calls).toEqual([`view:${id}:photo_proof:passport`]);
  });

  it("shows two files for one place in that document's section", async () => {
    const message = "Two files for the affidavit: aff.jpg, affidavit.jpg. Keep one.";
    await setup((i) => completeView(i, { slots, problems: [{ slot: "legal:affidavit", message }] }));
    expect(lines("Legal documents")).toEqual([expect.stringContaining(message)]);
    expect(row("Affidavit")).toHaveAttribute("data-status", "problem");
    expect(screen.queryByText("Not uploaded")).not.toBeInTheDocument();
  });
});
