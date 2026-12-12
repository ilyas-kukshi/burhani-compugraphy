import type { Applicant, Place, PortalAccountInput, SlotId } from "@bc/contracts";
import { matchPlace, portalFieldValues, type LocationLevel } from "@bc/core";
import { choose, exists, fill, optionsOf, pageText, tick, valueOf, waitFor, type PortalPage } from "../../page.js";
import { onAttachedPage, replaceDocuments } from "./attach.js";
import { PortalLoggedOut, SubmissionStopped } from "./errors.js";
import { paths, sel, uploadSlot, type PortalUrls } from "./portal.js";
import { openService } from "./session.js";

/** The steps of one applicant (spec 0005, "Submitting"), reported before each runs. */
export type SubmissionStep = "open_form" | "fill" | "preview" | "create" | "read_id" | "upload" | "summary" | "reopen" | "save" | "replace";

export interface PreparedFile {
  slot: SlotId;
  /** Absolute path of the prepared copy on this computer. */
  path: string;
}

export interface SubmitInput {
  applicant: Pick<Applicant, "id" | "details">;
  account: PortalAccountInput;
  files: PreparedFile[];
  urls: PortalUrls;
}

export interface SubmitHooks {
  /** Called before each step. May throw to stop (only ever called where stopping is safe). */
  step(step: SubmissionStep): Promise<void> | void;
  /** Called just before the click that creates the application; must be saved before it returns. */
  beforeCreate(): Promise<void>;
  /** Called with the ID the moment it's read; must be saved before it returns. */
  created(applicationId: string, districtId: string): Promise<void>;
  /** Every live list read, so the app's saved copy stays current. */
  liveList?(level: LocationLevel, parentId: string | undefined, options: Place[]): void;
}

const LONG = 120_000;
const places = (options: { value: string; text: string }[]): Place[] => options.map((o) => ({ id: o.value, name: o.text }));

/** Opens the change-of-name form; tells a logged-out portal from a page that didn't load. */
async function openForm(page: PortalPage, url: string, urls: PortalUrls): Promise<void> {
  const tryOpen = async () => {
    try {
      await page.goto(url, 60_000);
    } catch {
      return false;
    }
    // The form is in the page as it loads; a short wait covers slow scripts. Without the full hand-off
    // it opens with the account holder's name empty, and the portal refuses it: not ready.
    if (!(await waitFor(page, sel.form, 3000))) return false;
    return page.evaluate<boolean>("(s) => Boolean(document.querySelector(s)?.value?.trim())", sel.accountName);
  };
  if (await tryOpen()) return;
  // Not the form: is the login gone, or only the gazette hand-off, or is the page itself broken?
  await page.goto(urls.aapleSarkar + paths.aapleHome, 60_000).catch(() => undefined);
  if (!(await exists(page, sel.aapleLoggedIn).catch(() => false))) throw new PortalLoggedOut();
  await openService(page, urls).catch(() => false);
  if (await tryOpen()) return;
  if (SESSION_ENDED.test(await pageText(page).catch(() => ""))) throw new PortalLoggedOut();
  throw new SubmissionStopped({ kind: "stopped_before_create", detail: "the form didn't load" });
}

/** What the gazette site says when its hand-off from Aaple Sarkar is missing or old. */
const SESSION_ENDED = /session\s+(has\s+)?expired|login again/i;

/**
 * The portal's taluka and village lists, read the way its own page reads them (seen 12 Dec 2026). Not
 * from the page's list boxes: those keep their old options until the answer arrives, and a new form
 * opens with an unrelated village ("Kari") already in the village box.
 */
export const readPortalList = (page: PortalPage, parentId: string, key: "SubDistrict" | "Village") =>
  page.evaluate<Place[]>(
    `async ([id, key]) => {
      const r = await fetch("/Religion/FillDropDownList?id=" + encodeURIComponent(id) + "&key=" + key, { credentials: "include" });
      if (!r.ok) throw new Error("list " + key + " " + id + ": " + r.status);
      return (await r.json())
        .map((o) => ({ id: String(o.Value), name: String(o.Text).trim() }))
        .filter((o) => o.id && o.id !== "0" && o.id !== "-1");
    }`,
    [parentId, key],
  );

/** Waits until the page's own list box has loaded the option (the portal fills it after a moment). */
async function waitForOption(page: PortalPage, selector: string, value: string, timeoutMs = 30_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    if (await page.evaluate<boolean>("([s, v]) => [...(document.querySelector(s)?.options ?? [])].some((o) => o.value === v)", [selector, value])) return true;
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function chooseLocation(page: PortalPage, input: SubmitInput, hooks: SubmitHooks): Promise<string> {
  const { district, taluka, village } = input.applicant.details.location;
  if (!district || !taluka || !village) throw new SubmissionStopped({ kind: "stopped_before_create", detail: "district, taluka and village aren't all chosen" });
  const levels: Array<[LocationLevel, string, Place, Place | undefined]> = [
    ["district", sel.district, district, undefined],
    ["taluka", sel.taluka, taluka, district],
    ["village", sel.village, village, taluka],
  ];
  let districtId = "";
  let parentId: string | undefined;
  for (const [level, selector, saved, parent] of levels) {
    let live: Place[];
    try {
      live = level === "district" ? places(await optionsOf(page, selector)) : await readPortalList(page, parentId!, level === "taluka" ? "SubDistrict" : "Village");
    } catch {
      throw new SubmissionStopped({ kind: "stopped_before_create", detail: `the ${level} list didn't load` });
    }
    if (live.length === 0) throw new SubmissionStopped({ kind: "stopped_before_create", detail: `the ${level} list came back empty` });
    hooks.liveList?.(level, parentId, live);
    const match = matchPlace(saved, live);
    if (match.kind === "missing") throw new SubmissionStopped({ kind: "location", level, saved, ...(parent ? { parent } : {}) });
    // The page loads the same list into its own box after the parent was chosen; wait for it.
    if (!(await waitForOption(page, selector, match.option.id))) throw new SubmissionStopped({ kind: "stopped_before_create", detail: `the ${level} list didn't load on the form` });
    await choose(page, selector, match.option.id);
    if (level === "district") districtId = match.option.id;
    parentId = match.option.id;
  }
  return districtId;
}

async function fillForm(page: PortalPage, input: SubmitInput, hooks: SubmitHooks): Promise<string> {
  const values = portalFieldValues(input.applicant.details, input.account);
  await tick(page, sel.openCategory, true);
  const salutations = await optionsOf(page, sel.salutation);
  const plain = (t: string) => t.replace(/[.\s]/g, "").toUpperCase();
  const salutation = salutations.find((o) => plain(o.text) === values.salutation || plain(o.value) === values.salutation);
  if (!salutation) throw new SubmissionStopped({ kind: "portal_rejected", message: `the salutation '${values.salutation}' isn't on the portal's list` });
  await choose(page, sel.salutation, salutation.value);
  await choose(page, sel.gender, values.gender);
  await fill(page, sel.dob, values.dateOfBirth);
  // The portal works out the age when the date field loses focus.
  await page.evaluate<void>("() => { if (typeof window.DOBlur === 'function') window.DOBlur(); }");
  for (const [id, value] of Object.entries(values.text)) await fill(page, `#${id}`, value);
  const districtId = await chooseLocation(page, input, hooks);
  await tick(page, sel.declaration, true);
  return districtId;
}

/** The portal answered with alert boxes or messages next to fields: it didn't accept the form. */
async function rejection(page: PortalPage): Promise<string | undefined> {
  // Confirm boxes are the portal asking "are you sure?" (answered OK); alerts are its complaints.
  const alerts = page.takeDialogs().filter((d) => d.kind === "alert" && d.message.trim()).map((d) => d.message.trim());
  if (alerts.length) return alerts.join(" ");
  const messages = await page.evaluate<string[]>(
    `(box) => [...document.querySelectorAll(box + ", .field-validation-error, .error, .text-danger")]
      .filter((e) => e.offsetParent !== null)
      .map((e) => e.innerText.replace(/\\s+/g, " ").trim().replace(/^-\\s*/, ""))
      .filter(Boolean)`,
    sel.messageBox,
  );
  return messages.length ? messages.join(" ") : undefined;
}

/** First Proceed: the portal checks the form and shows its preview of what was filled. */
async function preview(page: PortalPage, input: SubmitInput): Promise<void> {
  page.takeDialogs();
  await page.click(sel.proceed);
  const { newName } = input.applicant.details;
  const until = Date.now() + 15_000;
  for (;;) {
    const refused = await rejection(page);
    if (refused) throw new SubmissionStopped({ kind: "portal_rejected", message: refused });
    // The portal's preview is a dialog whose read-only boxes repeat the new name.
    const shown = await page.evaluate<{ open: boolean; first: string; last: string }>(
      `([box, first, last]) => ({
        open: Boolean(document.querySelector(box)?.offsetParent),
        first: document.querySelector(first)?.value ?? "",
        last: document.querySelector(last)?.value ?? "",
      })`,
      [sel.preview, sel.previewNewFirst, sel.previewNewLast],
    );
    if (shown.open && shown.first.trim().toUpperCase() === newName.first.toUpperCase() && shown.last.trim().toUpperCase() === newName.last.toUpperCase()) return;
    if (Date.now() > until) throw new SubmissionStopped({ kind: "stopped_before_create", detail: "the preview didn't show what was filled" });
    await new Promise((r) => setTimeout(r, 300));
  }
}

async function readApplicationId(page: PortalPage): Promise<string | undefined> {
  if (!(await waitFor(page, sel.applicationId, 20_000))) return undefined;
  const id = (await valueOf(page, sel.applicationId))?.trim();
  return id && /^\d+$/.test(id) ? id : undefined;
}

async function upload(page: PortalPage, applicationId: string, files: PreparedFile[]): Promise<void> {
  if (!(await waitFor(page, sel.uploadSubmit, 20_000))) throw new SubmissionStopped({ kind: "after_create", applicationId, detail: "the upload page didn't load" });
  for (const file of files) {
    const target = uploadSlot(file.slot);
    if (!(await exists(page, target.input))) throw new SubmissionStopped({ kind: "after_create", applicationId, detail: `the upload page has no place for the ${file.slot.replace(/[_:-]/g, " ")}` });
    if (target.checkbox) await tick(page, target.checkbox, true);
    await page.setFiles(target.input, [file.path]);
  }
  page.takeDialogs();
  try {
    await page.click(sel.uploadSubmit, { navigation: true, timeoutMs: LONG });
  } catch {
    const refused = await rejection(page).catch(() => undefined);
    throw new SubmissionStopped({ kind: "after_create", applicationId, detail: refused ? `the portal refused the documents: ${refused}` : "documents weren't uploaded" });
  }
  // Still on the upload page (an error page, or the portal's own message): the documents didn't go.
  if ((await page.url()).includes("/Document")) {
    const refused = await rejection(page).catch(() => undefined);
    throw new SubmissionStopped({ kind: "after_create", applicationId, detail: refused ? `the portal refused the documents: ${refused}` : "documents weren't uploaded" });
  }
}

async function checkSummary(page: PortalPage, applicationId: string): Promise<void> {
  const ok = (await page.url()).includes("/MakePayment/Summary");
  const text = ok ? await pageText(page) : "";
  if (!ok || !text.replace(/\s/g, "").includes(applicationId) || !/500/.test(text)) {
    throw new SubmissionStopped({ kind: "after_create", applicationId, detail: "the payment summary didn't show it" });
  }
}

/**
 * One new applicant, start to payment summary (spec 0005 steps 2–6). The creating click happens only
 * after `beforeCreate` has saved; the ID is handed to `created` before anything else.
 */
export async function submitNew(page: PortalPage, input: SubmitInput, hooks: SubmitHooks): Promise<string> {
  await hooks.step("open_form");
  await openForm(page, input.urls.gazette + paths.form, input.urls);
  await hooks.step("fill");
  const districtId = await fillForm(page, input, hooks);
  await hooks.step("preview");
  await preview(page, input);

  await hooks.step("create");
  await hooks.beforeCreate();
  // From here until the ID is saved, nothing may stop the run.
  try {
    await page.click(sel.proceed, { navigation: true, timeoutMs: LONG });
  } catch {
    // Can't tell whether the portal created it: never click again.
  }
  const applicationId = await readApplicationId(page);
  if (!applicationId) throw new SubmissionStopped({ kind: "created_unknown" });
  await hooks.created(applicationId, districtId);

  await hooks.step("upload");
  await upload(page, applicationId, input.files);
  await hooks.step("summary");
  await checkSummary(page, applicationId);
  return applicationId;
}

/**
 * An application that already has an ID (a retry after it was created, or after a restart): reopened
 * through the portal's recovery route, never created again.
 */
export async function continueSaved(page: PortalPage, input: SubmitInput & { username: string; applicationId: string; districtId: string }, hooks: Pick<SubmitHooks, "step">): Promise<void> {
  const { applicationId } = input;
  await hooks.step("reopen");
  try {
    await openForm(page, input.urls.gazette + paths.reopen(input.username, applicationId, input.districtId), input.urls);
  } catch (e) {
    if (e instanceof SubmissionStopped) throw new SubmissionStopped({ kind: "after_create", applicationId, detail: "it couldn't be reopened on the portal" });
    throw e;
  }
  await tick(page, sel.declaration, true);
  page.takeDialogs();
  // Proceed may show the preview first; a second Proceed saves (the same application, not a new one).
  await page.click(sel.proceed);
  const moved = await waitForUrl(page, (u) => !u.includes("/Name/ChangeInName"), 5000);
  if (!moved) await page.click(sel.proceed, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
  const url = await page.url();

  if (url.includes("PressAttach")) {
    const listed = await page.evaluate<number>("() => [...document.querySelectorAll('a')].filter((a) => /view/i.test(a.innerText)).length");
    if (listed < input.files.length) throw new SubmissionStopped({ kind: "documents_missing_on_portal", applicationId, found: listed, expected: input.files.length });
    await hooks.step("summary");
    await page.click(sel.pressAttachContinue, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
  } else if (url.includes("/Document")) {
    const shown = await readApplicationId(page);
    if (shown && shown !== applicationId) throw new SubmissionStopped({ kind: "after_create", applicationId, detail: `the portal reopened a different application (${shown})` });
    await hooks.step("upload");
    await upload(page, applicationId, input.files);
    await hooks.step("summary");
  } else {
    throw new SubmissionStopped({ kind: "after_create", applicationId, detail: "it couldn't be reopened on the portal" });
  }
  await checkSummary(page, applicationId);
}

/**
 * Spec 0010: update an application already on the portal (same ID). Reopen it, fill every field again,
 * save (the form is in update mode), replace every document on the attached-documents page, and check the
 * payment summary. Returns the district it's now under.
 */
export async function updateSaved(
  page: PortalPage,
  input: SubmitInput & { username: string; applicationId: string; districtId: string },
  hooks: Pick<SubmitHooks, "step" | "liveList">,
): Promise<string> {
  const { applicationId } = input;
  const pdfs = input.files.filter((f) => /\.pdf$/i.test(f.path));
  if (pdfs.length) throw new SubmissionStopped({ kind: "update_pdf", applicationId, documents: pdfs.map((f) => `The ${f.slot.replace(/^legal:/, "").replace(/[_:-]/g, " ")}`).join(", ") });
  await hooks.step("reopen");
  try {
    await openForm(page, input.urls.gazette + paths.reopen(input.username, applicationId, input.districtId), input.urls);
  } catch (e) {
    if (e instanceof SubmissionStopped) throw new SubmissionStopped({ kind: "update_failed", applicationId, detail: "it couldn't be reopened on the portal" });
    throw e;
  }
  await hooks.step("fill");
  const districtId = await fillForm(page, input, { step: hooks.step, beforeCreate: async () => undefined, created: async () => undefined, ...(hooks.liveList ? { liveList: hooks.liveList } : {}) });
  await hooks.step("preview");
  await preview(page, input);
  await hooks.step("save");
  page.takeDialogs();
  await page.click(sel.proceed, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
  // With no documents left on it (an update stopped after deleting them), saving leads to the first
  // upload page instead: upload there.
  if ((await page.url()).includes("/Document")) {
    const shown = await readApplicationId(page);
    if (shown !== applicationId) throw new SubmissionStopped({ kind: "update_failed", applicationId, detail: `the portal opened the upload page for ${shown ?? "an unknown application"}` });
    await hooks.step("upload");
    await upload(page, applicationId, input.files);
    await hooks.step("summary");
    await checkSummary(page, applicationId);
    return districtId;
  }
  if (!(await onAttachedPage(page, applicationId))) {
    const refused = await rejection(page).catch(() => undefined);
    if (refused) throw new SubmissionStopped({ kind: "portal_rejected", message: refused });
    throw new SubmissionStopped({ kind: "update_failed", applicationId, detail: "the portal didn't show its documents page after saving" });
  }
  await hooks.step("replace");
  await replaceDocuments(page, applicationId, input.files);
  await hooks.step("summary");
  await page.click(sel.pressAttachContinue, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
  await checkSummary(page, applicationId);
  return districtId;
}

async function waitForUrl(page: PortalPage, test: (url: string) => boolean, timeoutMs: number): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    if (test(await page.url())) return true;
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Opens a saved application's form by its ID (recovery route). Throws PortalLoggedOut or SubmissionStopped. */
export async function openSavedForm(page: PortalPage, urls: PortalUrls, saved: { username: string; applicationId: string; districtId: string }): Promise<void> {
  await openForm(page, urls.gazette + paths.reopen(saved.username, saved.applicationId, saved.districtId), urls);
}

/** Open on portal (spec 0005, "Submitted applicants"): the saved application, pre-filled and editable. */
export async function openSaved(page: PortalPage, urls: PortalUrls, saved: { username: string; applicationId: string; districtId: string }): Promise<boolean> {
  try {
    await openForm(page, urls.gazette + paths.reopen(saved.username, saved.applicationId, saved.districtId), urls);
    return true;
  } catch (e) {
    if (e instanceof PortalLoggedOut) throw e;
    return false;
  }
}
