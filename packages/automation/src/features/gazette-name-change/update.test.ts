import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Browser, BrowserContext, Page } from "playwright-core";
import type { Applicant, SubmissionEvent } from "@bc/contracts";
import { applySubmissionEvent, changeRequestedRecord } from "@bc/core";
import { FakePortal, OPERATOR } from "../../test/fakePortal.js";
import { launchChrome, logInLikeTheOperator, playwrightPage } from "../../test/playwrightPage.js";
import type { PortalPage } from "../../page.js";
import { runBatch, type JournalEntry, type RunHooks } from "./run.js";

/** Spec 0010 AC 4-8 against the fake portal's attached-documents page (as seen on the real one), with real Chrome. */
const ilyas = { id: "u1", name: "Ilyas" };
const ctx = () => ({ by: ilyas, now: new Date().toISOString() });
const dir = mkdtempSync(join(tmpdir(), "bc-update-"));
const file = (name: string, fill = 1) => {
  const p = join(dir, name);
  writeFileSync(p, Buffer.alloc(2048, fill));
  return p;
};
const FIRST = [
  { slot: "photo" as const, path: file("photo.jpg") },
  { slot: "photo_proof:aadhaar" as const, path: file("pp.jpg") },
  { slot: "address_proof:aadhaar" as const, path: file("ap.jpg") },
  { slot: "legal:affidavit" as const, path: file("aff.jpg") },
  { slot: "application_form" as const, path: file("form.jpg") },
];
const ACCOUNT = { username: OPERATOR.username, salutation: "MR" as const, dateOfBirth: "15/08/1970", gender: "M" as const, email: "a@example.com" };
const THANE = { district: { id: "517", name: "Thane" }, taluka: { id: "4202", name: "Kalyan" }, village: { id: "5600", name: "Titwala" } };

let browser: Browser;
let context: BrowserContext;
let raw: Page;
let page: PortalPage;
let portal: FakePortal;

beforeAll(async () => {
  browser = await launchChrome();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});
beforeEach(async () => {
  portal = new FakePortal();
  await portal.start();
  context = await browser.newContext();
  raw = await context.newPage();
  page = playwrightPage(raw);
  await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
});
afterEach(async () => {
  await context.close();
  await portal.stop();
});

function hooksFor(get: () => Applicant, set: (a: Applicant) => void, files: () => typeof FIRST, extra: Partial<RunHooks> = {}): RunHooks & { journal: (e: JournalEntry) => void; notes: string[] } {
  const notes: string[] = [];
  return {
    notes,
    prepare: async () => ({ ok: true, applicant: get(), files: files(), account: ACCOUNT }),
    report: async (_id, e: SubmissionEvent) => {
      const r = applySubmissionEvent(get(), e, ctx());
      if (!r.ok) throw new Error(r.message);
      set(r.applicant);
      return r.applicant;
    },
    progress: () => undefined,
    journal: (e) => void (e.note && notes.push(e.note)),
    waitForLogin: async () => undefined,
    stopRequested: () => false,
    ...extra,
  };
}

/** Submitted on the fake portal, then Change (and an edit). */
async function submittedThenChanged(edit: (a: Applicant) => Applicant = (a) => a) {
  let a: Applicant = {
    id: "a1",
    oldName: { first: "SANA", last: "SHAIKH" },
    newName: { first: "SANA", last: "KHAN" },
    source: "handwritten_form",
    stage: "ready_to_submit",
    details: {
      source: "handwritten_form",
      oldName: { first: "SANA", last: "SHAIKH" },
      newName: { first: "SANA", last: "KHAN" },
      reason: "DUE TO MARRIAGE",
      address: "1 MARINE DRIVE, MUMBAI",
      pincode: "400020",
      formMobile: "",
      minor: false,
      location: THANE,
    },
    version: 1,
    createdAt: ctx().now,
    createdBy: ilyas,
    updatedAt: ctx().now,
    updatedBy: ilyas,
  };
  const h = hooksFor(() => a, (x) => (a = x), () => FIRST);
  await runBatch(page, { batchId: "b1", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
  expect(a.stage).toBe("submitted");
  const changed = changeRequestedRecord(a, ctx());
  if (!changed.ok) throw new Error(changed.message);
  a = edit(changed.applicant);
  return { get: () => a, set: (x: Applicant) => (a = x), id: a.portal!.applicationId };
}

describe("updating a submitted application (spec 0010)", () => {
  it("refills every field, replaces every document, keeps the ID, and ends Submitted", async () => {
    const s = await submittedThenChanged((a) => ({ ...a, details: { ...a.details, reason: "CHANGE IN SURNAME", address: "5 NEW ROAD, THANE" } }));
    const newAff = file("aff-new.jpg", 7);
    const files = FIRST.map((f) => (f.slot === "legal:affidavit" ? { ...f, path: newAff } : f));
    const h = hooksFor(s.get, s.set, () => files, { alreadyPaid: async () => false });
    const result = await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(result.submitted).toEqual(["a1"]);
    expect(s.get()).toMatchObject({ stage: "submitted", applicationId: s.id });
    expect(s.get().portalUpdate).toBeUndefined();
    expect(portal.applications.size).toBe(1); // never a second application
    const onPortal = portal.applications.get(s.id)!;
    expect(onPortal.saves).toBe(1);
    expect(onPortal.fields).toMatchObject({ Reasion: "CHANGE IN SURNAME" });
    expect(Object.values(onPortal.fields).some((v) => v === "5 NEW ROAD, THANE")).toBe(true);
    expect(Object.keys(onPortal.files).sort()).toEqual(["Photoupload", "file_10_2622", "file_1_2756", "file_2_2614", "file_9_1611"]);
    expect(Buffer.from(onPortal.files.file_9_1611!.bytes!).equals(Buffer.alloc(2048, 7))).toBe(true); // the new affidavit
    expect(onPortal.files.file_9_1611!.info).toBe("LegalDocument");
    expect(h.notes.at(-1)).toBe(`Updated ${s.id} on the portal.`);
  }, 180_000);

  // Spec 0026
  it("adds several photo proofs and address proofs when updating", async () => {
    const s = await submittedThenChanged();
    const files = [...FIRST, { slot: "photo_proof:passport", path: file("ppt.jpg") }, { slot: "address_proof:electricity-bill", path: file("eb.jpg") }] as unknown as typeof FIRST;
    const h = hooksFor(s.get, s.set, () => files, { alreadyPaid: async () => false });
    const result = await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(result.submitted).toEqual(["a1"]);
    expect(Object.keys(portal.applications.get(s.id)!.files).sort()).toEqual(["Photoupload", "file_10_2622", "file_1_2612", "file_1_2756", "file_2_1587", "file_2_2614", "file_9_1611"]);
  }, 180_000);

  it("picks the one Photo / Application Form kind whatever the portal calls it", async () => {
    const s = await submittedThenChanged();
    portal.failures.add("attach_other_wording");
    const h = hooksFor(s.get, s.set, () => FIRST, { alreadyPaid: async () => false });
    const result = await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(result.submitted).toEqual(["a1"]);
    expect(Object.keys(portal.applications.get(s.id)!.files)).toHaveLength(5);
  }, 180_000);

  it("changes nothing when the portal already shows it paid", async () => {
    const s = await submittedThenChanged();
    const before = JSON.stringify(portal.applications.get(s.id)!.fields);
    const h = hooksFor(s.get, s.set, () => FIRST, { alreadyPaid: async () => true });
    const result = await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(result.skipped).toEqual(["a1"]);
    expect(JSON.stringify(portal.applications.get(s.id)!.fields)).toBe(before);
    expect(h.notes.at(-1)).toMatch(/Already paid on the portal/);
  }, 180_000);

  it("stops before touching the portal when a document is a PDF", async () => {
    const s = await submittedThenChanged();
    const files = FIRST.map((f) => (f.slot === "legal:affidavit" ? { ...f, path: file("aff.pdf") } : f));
    const h = hooksFor(s.get, s.set, () => files, { alreadyPaid: async () => false });
    await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(s.get()).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation" } });
    expect(s.get().needsFix!.reason).toBe("The affidavit is a PDF. When updating, the portal takes only JPG: scan it as one JPG page, then Retry.");
    expect(Object.keys(portal.applications.get(s.id)!.files)).toHaveLength(5); // untouched
  }, 180_000);

  it("a document the portal refuses → Needs fix Retry; Retry finishes the update on the same ID", async () => {
    const s = await submittedThenChanged();
    portal.failures.add("attach_refused");
    const h = hooksFor(s.get, s.set, () => FIRST, { alreadyPaid: async () => false });
    await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(s.get()).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation" } });
    expect(s.get().needsFix!.reason).toMatch(new RegExp(`^Updating ${s.id} on the portal stopped: the portal didn't take the photo: Document not uploaded\\. Retry`));
    expect(s.get().portalUpdate).toBeDefined();
    portal.failures.delete("attach_refused");
    const retry = await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(retry.submitted).toEqual(["a1"]);
    expect(s.get()).toMatchObject({ stage: "submitted", applicationId: s.id });
    expect(Object.keys(portal.applications.get(s.id)!.files)).toHaveLength(5);
    expect(portal.applications.size).toBe(1);
  }, 240_000);

  it("a field the portal refuses → Needs fix Edit details, with its message", async () => {
    const s = await submittedThenChanged();
    portal.failures.add("reject_email");
    const h = hooksFor(s.get, s.set, () => FIRST, { alreadyPaid: async () => false });
    await runBatch(page, { batchId: "b2", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username }, h);
    expect(s.get()).toMatchObject({ stage: "needs_fix", needsFix: { action: "edit_details" } });
    expect(s.get().portalUpdate).toBeDefined();
  }, 180_000);
});
