import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, type ApiClient } from "@bc/api-client";
import { ApplicantPage, type ApplicantPageProps } from "./ApplicantPage";
import { testLocations } from "./testing";

// Tests run from the repo root.
const template = new Uint8Array(readFileSync(resolve(process.cwd(), "packages/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf")));

beforeAll(() => {
  // jsdom has no object URLs; the page uses them for the preview and the download link.
  URL.createObjectURL = vi.fn(() => "blob:application-form");
  URL.revokeObjectURL = vi.fn();
});

const REASON = "Reason for change of name";

function setup(props: Partial<ApplicantPageProps> = {}) {
  const user = userEvent.setup();
  const api = props.api ?? new MockApiClient();
  const onDone = vi.fn();
  const onCancel = vi.fn();
  const confirmDiscard = vi.fn(() => true);
  render(
    <ApplicantPage
      api={api}
      locations={testLocations}
      loadTemplate={async () => template}
      confirmDiscard={confirmDiscard}
      onDone={onDone}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { user, api, onDone, onCancel, confirmDiscard };
}

const field = (name: string) => screen.getByRole(name === REASON ? "combobox" : "textbox", { name });
const ready = () => screen.findByRole("heading", { name: /New applicant|Edit applicant/ });

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field("Old name: Name"), "anita");
  await user.type(field("Old name: Surname"), "desai");
  await user.type(field("New name: Name"), "anita");
  await user.type(field("New name: Father's or husband's name"), "suresh");
  await user.type(field("New name: Surname"), "patil");
  await user.type(field("Reason for change of name"), "marriage");
  await user.type(field("Address"), "12 shanti nagar, thane");
  await user.type(field("Pincode"), "400601");
}

// AC 9: fields, block letters, messages beside fields; save allowed with missing fields, blocked by invalid ones.
describe("new applicant", () => {
  it("converts typing to block letters", async () => {
    const { user } = setup();
    await ready();
    await user.type(field("Old name: Name"), "anita");
    expect(field("Old name: Name")).toHaveValue("ANITA");
  });

  it("leaves the mobile printed on the form empty and optional", async () => {
    const { user, onDone } = setup();
    await ready();
    const mobile = field("Mobile number printed on the form (optional)");
    expect(mobile).toHaveValue("");
    await user.type(field("Old name: Name"), "anita");
    await user.type(field("New name: Name"), "anita");
    await user.type(field("New name: Surname"), "patil");
    await user.type(field("Reason for change of name"), "marriage");
    await user.type(field("Address"), "12 shanti nagar, thane");
    await user.type(field("Pincode"), "400601");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0]![1]).toBe("Saved ANITA PATIL.");
  });

  it("shows a message beside a field once you leave it", async () => {
    const { user } = setup();
    await ready();
    await user.type(field("Old name: Name"), "r.k.");
    await user.tab();
    expect(field("Old name: Name")).toHaveAccessibleDescription("Use letters and spaces only.");
    expect(field("Old name: Name")).toHaveAttribute("aria-invalid", "true");
  });

  // Spec 0017, acceptance 1, 2 and 7.
  it("suggests the reason while typing: Tab fills it, typing carries on, and Tab then moves on", async () => {
    const { user } = setup();
    await ready();
    await user.click(field(REASON));
    await user.keyboard("change in f{Tab}");
    expect(field(REASON)).toHaveValue("CHANGE IN FIRST NAME ");
    expect(field(REASON)).toHaveFocus();
    await user.keyboard("and change in m{Tab}");
    expect(field(REASON)).toHaveValue("CHANGE IN FIRST NAME AND CHANGE IN MIDDLE NAME ");
    await user.tab();
    expect(field("Address")).toHaveFocus();
    expect(field(REASON)).toHaveValue("CHANGE IN FIRST NAME AND CHANGE IN MIDDLE NAME");
    expect(screen.getByText("46 / 100")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Common reasons" })).toBeNull();
  });

  it("fills with Enter without saving, and saves the reason without the space left after it", async () => {
    const { user, api, onDone } = setup();
    await ready();
    await fillValid(user);
    await user.clear(field(REASON));
    await user.type(field(REASON), "sp{Tab}and ch{Tab}due to ma{Enter}");
    expect(field(REASON)).toHaveValue("SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME DUE TO MARRIAGE ");
    expect(onDone).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const saved = await api.getApplicant(onDone.mock.calls[0]![0].id);
    expect(saved.details.reason).toBe("SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME DUE TO MARRIAGE");
  });

  it("counts the address against the portal's 100 characters", async () => {
    const { user } = setup();
    await ready();
    await user.type(field("Address"), "12 shanti nagar");
    expect(screen.getByText("15 / 100")).toBeInTheDocument();
  });

  it("saves incomplete details and says what's still missing", async () => {
    const { user, onDone } = setup();
    await ready();
    await user.type(field("Old name: Name"), "anita");
    await user.type(field("New name: Name"), "anita s");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [applicant, message] = onDone.mock.calls[0]!;
    expect(applicant.stage).toBe("preparing");
    expect(message).toBe("Saved ANITA S. 3 details still missing.");
  });

  it("blocks saving while a value is invalid, showing every message", async () => {
    const { user, onDone, api } = setup();
    const create = vi.spyOn(api, "createApplicant");
    await ready();
    await user.type(field("Pincode"), "500001");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(field("Pincode")).toHaveAccessibleDescription("Enter a 6-digit Maharashtra pincode (it starts with 4).");
    expect(create).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("records a minor and the optional location", async () => {
    const { user, api } = setup();
    const create = vi.spyOn(api, "createApplicant");
    await ready();
    await fillValid(user);
    await user.click(screen.getByRole("checkbox", { name: "Applicant is a minor" }));
    await user.click(screen.getByRole("combobox", { name: "District" }));
    await user.click(await screen.findByRole("option", { name: "Thane" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toMatchObject({ minor: true, location: { district: { id: "517", name: "Thane" } } });
  });

  it("warns, without blocking, when the same old and new name already exist", async () => {
    const { user } = setup();
    await ready();
    await user.type(field("Old name: Name"), "ravi");
    await user.type(field("Old name: Father's or husband's name"), "kumar");
    await user.type(field("Old name: Surname"), "sharma");
    await user.type(field("New name: Name"), "ravi");
    await user.type(field("New name: Father's or husband's name"), "kumar");
    await user.type(field("New name: Surname"), "verma");
    expect(await screen.findByText(/An applicant with the same old and new name already exists/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});

// AC 10: Save and generate form only for forms generated here; produces Download and Print.
describe("generating the form", () => {
  it("offers Save and generate form only for forms generated here", async () => {
    const { user } = setup();
    await ready();
    expect(screen.getByRole("button", { name: "Save and generate form" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Handwritten form" }));
    expect(screen.queryByRole("button", { name: "Save and generate form" })).not.toBeInTheDocument();
  });

  it("saves, generates the filled form and offers Download and Print", async () => {
    const { user, api, onDone } = setup();
    const mark = vi.spyOn(api, "markFormGenerated");
    await ready();
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Save and generate form" }));
    expect(await screen.findByRole("heading", { name: "Form ready for ANITA SURESH PATIL" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute("download", "Application form - ANITA SURESH PATIL.pdf");
    expect(screen.getByRole("button", { name: "Print" })).toBeInTheDocument();
    expect(mark).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Back to dashboard" }));
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ checklist: expect.objectContaining({ formGenerated: true }) }), "Form generated for ANITA SURESH PATIL.");
  });

  it("names the field to shorten when it can't fit the form, keeping the applicant saved", async () => {
    const { user, onDone } = setup();
    await ready();
    await fillValid(user);
    await user.clear(field("Old name: Name"));
    await user.type(field("Old name: Name"), "balkrishna vitthalrao mahadeo dattatray patil");
    await user.click(screen.getByRole("button", { name: "Save and generate form" }));
    expect(await screen.findByText("Saved, but the form can't be generated yet. Shorten the highlighted field.")).toBeInTheDocument();
    expect(field("Old name: Name")).toHaveAccessibleDescription("Too long to fit the form's box.");
    expect(onDone).not.toHaveBeenCalled();
  });
});

// AC 11: editing.
describe("editing", () => {
  it("opens with the saved values", async () => {
    setup({ applicantId: "ap-08" });
    await ready();
    expect(field("Old name: Surname")).toHaveValue("PATIL");
    expect(field("New name: Surname")).toHaveValue("PATIL");
    expect(screen.getByRole("radio", { name: "Generate it here" })).toBeChecked();
  });

  it("says the printed form no longer matches when a printed field changes", async () => {
    const { user } = setup({ applicantId: "ap-08" });
    await ready();
    expect(screen.queryByText(/The printed form no longer matches/)).not.toBeInTheDocument();
    await user.type(field("Address"), " EAST");
    expect(screen.getByText("The printed form no longer matches. Generate it again and get it signed again.")).toBeInTheDocument();
  });

  // Spec 0003 AC 18
  it("says who last changed it and when", async () => {
    setup({ applicantId: "ap-08" });
    await ready();
    expect(screen.getByText(/Last changed by (Ilyas Kukshiwala|Huzaifa), \d+ \w+, \d\d:\d\d/)).toBeInTheDocument();
  });

  // Spec 0003 AC 17
  it("explains a save conflict and keeps what was typed", async () => {
    const api = new MockApiClient();
    const { user } = setup({ api, applicantId: "ap-08" });
    await ready();
    const other = await api.getApplicant("ap-08");
    await api.updateApplicant("ap-08", { ...other.details, address: "SOMEONE ELSE ROAD" }, other.version);
    await user.type(field("Address"), " EAST");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Someone else changed this applicant while you were editing. Reload to see their changes, then make yours again.");
    expect((field("Address") as HTMLInputElement).value).toMatch(/ EAST$/);
  });

  it("shows a saved applicant's problems as soon as it opens", async () => {
    setup({ applicantId: "ap-21" });
    await ready();
    expect(screen.getByText("The portal allows 100 characters (this is 103).")).toBeInTheDocument();
  });

  it("returns a Needs fix 'Edit details' applicant once fixed", async () => {
    const { user, onDone } = setup({ applicantId: "ap-21" });
    await ready();
    await user.clear(field("Address"));
    await user.type(field("Address"), "shorter address, airoli");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0]![0].stage).toBe("preparing");
  });
});

// AC 12: cancel asks first when something was typed; a failed save keeps what was typed.
describe("cancel and failures", () => {
  it("cancels straight away when nothing was typed", async () => {
    const { user, onCancel, confirmDiscard } = setup();
    await ready();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });

  it("asks before discarding typed changes, and stays if you say no", async () => {
    const confirmDiscard = vi.fn(() => false);
    const { user, onCancel } = setup({ confirmDiscard });
    await ready();
    await user.type(field("Old name: Name"), "anita");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirmDiscard).toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("keeps what was typed when saving fails", async () => {
    const api: ApiClient = new MockApiClient();
    vi.spyOn(api, "createApplicant").mockRejectedValue(new Error("offline"));
    const { user } = setup({ api });
    await ready();
    await user.type(field("Old name: Name"), "anita");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Couldn't save. Check the connection and try again.")).toBeInTheDocument();
    expect(field("Old name: Name")).toHaveValue("ANITA");
  });
});

// Spec 0009
describe("once the portal has the application", () => {
  it("shows the details read-only, saying why", async () => {
    const { user, onCancel } = setup({ applicantId: "ap-10" });
    expect(await screen.findByRole("heading", { name: "Applicant" })).toBeInTheDocument();
    expect(field(REASON)).toBeDisabled();
    await user.click(field(REASON));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("note")).toHaveTextContent("Created on the portal as 2651741652239600444521. The app doesn't change details on the portal, so they're read-only here.");
    expect(field("Old name: Surname")).toHaveValue("SHARMA");
    expect(field("Old name: Surname")).toBeDisabled();
    expect(field("Address")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /generate/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to dashboard" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("a complete handwritten applicant in Preparing is editable", async () => {
    const { user, onDone } = setup({ applicantId: "ap-06" });
    expect(await screen.findByRole("heading", { name: "Edit applicant" })).toBeInTheDocument();
    await user.type(field("Address"), " EAST");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
});

// Spec 0011.
describe("archiving from the applicant page", () => {
  it("archives after asking, and returns to the dashboard with a message", async () => {
    const { user, api, onDone } = setup({ applicantId: "ap-06" });
    expect(await screen.findByRole("heading", { name: "Edit applicant" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(within(screen.getByRole("dialog", { name: /^Archive / })).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ id: "ap-06" }), expect.stringMatching(/ is archived\. Restore it from Archived\.$/)));
    expect((await api.getApplicant("ap-06")).archived).toBeDefined();
  });

  it("shows an archived applicant read-only, with who archived it and why, and Restore", async () => {
    const api = new MockApiClient();
    await api.archiveApplicant("ap-06", "Duplicate entry");
    const { user, onDone } = setup({ api, applicantId: "ap-06" });
    expect(await screen.findByRole("heading", { name: "Applicant" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/Archived by .*: Duplicate entry\. It's read-only until an Owner restores it\./);
    expect(field("Address")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.not.objectContaining({ archived: expect.anything() }), expect.stringMatching(/ is restored, in /)));
  });
});

// Spec 0012.
describe("DGPS's decision on the applicant page", () => {
  it("shows the registration number and opens DGPS's page", async () => {
    const onViewOnDgps = vi.fn();
    const { user } = setup({ applicantId: "ap-a1", onViewOnDgps });
    expect(await screen.findByText(/^Approved by DGPS, checked .*\. Next: the gazette\./)).toBeInTheDocument();
    // Spec 0014: the registration number copies on tap.
    expect(screen.getByRole("button", { name: "Copy registration number M-26412091" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View on DGPS" }));
    expect(onViewOnDgps).toHaveBeenCalledWith(expect.objectContaining({ id: "ap-a1" }));
  });
  it("shows a rejection in DGPS's words", async () => {
    setup({ applicantId: "ap-r1" });
    expect(await screen.findByText(/^Rejected by DGPS, checked .*: Your application rejected by DGPS\. Reason: affidavit name doesn't match the ID proof\.$/)).toBeInTheDocument();
  });

  // Spec 0025.
  it("lets a rejected application be edited, for the new one", async () => {
    const { user, api } = setup({ applicantId: "ap-r1" });
    expect(await screen.findByRole("heading", { name: "Edit applicant" })).toBeInTheDocument();
    expect(screen.getByText(/^Changes here are for the new application\./)).toBeInTheDocument();
    await user.clear(field("New name: Surname"));
    await user.type(field("New name: Surname"), "khureshi");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(async () => expect((await api.getApplicant("ap-r1")).details.newName.last).toBe("KHURESHI"));
    expect(await api.getApplicant("ap-r1")).toMatchObject({ stage: "needs_fix", filedDetails: { newName: { last: "KURESHI" } } });
  });

  it("keeps the rejected application under Earlier applications", async () => {
    const api = new MockApiClient();
    const before = await api.getApplicant("ap-r1");
    await api.updateApplicant("ap-r1", { ...before.details, newName: { ...before.details.newName, last: "KHURESHI" } }, before.version);
    await api.fileAgain("ap-r1");
    const onViewOnDgps = vi.fn();
    const onReceipt = vi.fn(async () => "Log in first.");
    const { user } = setup({ applicantId: "ap-r1", api, onViewOnDgps, onReceipt });
    const earlier = within(await screen.findByRole("region", { name: "Earlier applications" }));
    expect(earlier.getByRole("button", { name: "Copy earlier application number 2651741652239600442097" })).toBeInTheDocument();
    expect(earlier.getByText(/^Rejected by DGPS 10 Dec.*affidavit name doesn't match the ID proof\.$/)).toBeInTheDocument();
    expect(earlier.getByText(/^Paid 05\/12\/2026\. Filed again by /)).toBeInTheDocument();
    expect(earlier.getByText("Filed as FARHAN ABDUL QURESHI → FARHAN ABDUL KURESHI")).toBeInTheDocument();
    await user.click(earlier.getByRole("button", { name: "View on DGPS" }));
    expect(onViewOnDgps).toHaveBeenCalledWith(expect.objectContaining({ applicationId: "2651741652239600442097" }));
    await user.click(earlier.getByRole("button", { name: "Receipt" }));
    expect(onReceipt).toHaveBeenCalledWith("ap-r1", "2651741652239600442097");
    expect(await earlier.findByText("Log in first.")).toBeInTheDocument();
    // The new application's details can be edited; it isn't on the portal yet.
    expect(screen.getByRole("heading", { name: "Edit applicant" })).toBeInTheDocument();
  });
});
