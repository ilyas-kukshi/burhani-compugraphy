import type { SlotId } from "@bc/contracts";
import { choose, fill, waitFor, waitForOptions, type PortalPage } from "../../page.js";
import { SubmissionStopped } from "./errors.js";

/**
 * The attached-documents page (`/Aspx/PressAttach.aspx`) that a reopened application leads to (spec
 * 0010; seen on the real portal 12 Dec 2026). Documents are added one at a time (Document Type → Related
 * Document by name → file → Add) and deleted per row. It takes only .jpg/.jpeg up to 1 MB.
 */
export interface AttachedRow {
  type: string;
  related: string;
}

interface Target {
  category: number;
  related: RegExp;
  /** "Document Information", as the first upload page fills it. */
  info: string;
}

const T = (category: number, related: RegExp, info: string): Target => ({ category, related, info });
const ATTACH: Record<SlotId, Target> = {
  photo: T(11, /^photo$/i, "Photo"),
  "photo_proof:aadhaar": T(1, /adh?a+r/i, "PhotoProof"),
  "photo_proof:pan": T(1, /^pan\b|^pan\s*card|pancard/i, "PhotoProof"), // the portal writes "PanCard"
  "photo_proof:driving-licence": T(1, /driving|licen[cs]e/i, "PhotoProof"),
  "photo_proof:election-card": T(1, /election|voter/i, "PhotoProof"),
  "photo_proof:passport": T(1, /passport/i, "PhotoProof"),
  "address_proof:aadhaar": T(2, /adh?a+r/i, "AddressProof"),
  "address_proof:electricity-bill": T(2, /electric|light/i, "AddressProof"),
  "address_proof:ration-card": T(2, /ration/i, "AddressProof"),
  "age_proof:birth-certificate": T(4, /birth/i, "AgeProof"),
  "age_proof:lc-bonafide": T(4, /bona|leaving|\blc\b/i, "AgeProof"),
  "legal:affidavit": T(9, /affidavit/i, "LegalDocument"),
  "legal:marriage-certificate": T(9, /marriage/i, "LegalDocument"),
  "legal:leaving-certificate": T(9, /leaving/i, "LegalDocument"),
  "legal:birth-certificate": T(9, /birth/i, "LegalDocument"),
  application_form: T(10, /application form/i, "ApplicationForm"),
};
/**
 * The Related Document options on the real page (read 15 Dec 2026, every Document Type), for tests: each
 * slot must match exactly one option of its type.
 */
export const REAL_RELATED: Record<number, string[]> = {
  1: ["Adhar Card", "Driving licence", "PanCard", "Election Card", "Passport"],
  2: ["Adhar Card", "Ration Card", "Electricity Bill"],
  4: ["Birth Certificate", "LC / Bonafide certificate"],
  9: ["Marriage Certificate", "Affidavit", "Leaving Certificate", "Birth Certificate"],
  10: ["Downloaded Application Form"],
  11: ["Photo"],
};

/** The option a slot takes from a list of its type's options (exactly one), for tests and the page alike. */
export function relatedOptionFor(slot: SlotId, options: string[]): string[] {
  const target = ATTACH[slot];
  const matches = options.filter((o) => target.related.test(o));
  return matches.length === 0 && SINGLE_KIND.has(target.category) && options.length === 1 ? options : matches;
}

export const categoryOf = (slot: SlotId) => ATTACH[slot].category;

/** Document Types with one kind of document: Application Form (10), Photo (11). */
const SINGLE_KIND = new Set([10, 11]);
const TYPE_NAMES: Record<number, RegExp> = { 1: /photo proof/i, 2: /address proof/i, 4: /age proof/i, 9: /legal/i, 10: /application form/i, 11: /^photo$/i };

const sel = {
  grid: "#AttachmentDisplayGrid",
  category: "#ddlDocumentCategory",
  related: "#DropAttach",
  file: "#FileUpload1",
  info: "#txt_DocInfo",
  add: "#Add",
};

const LONG = 120_000;

/** The documents listed on the page. */
export function readAttached(page: PortalPage): Promise<AttachedRow[]> {
  return page.evaluate<AttachedRow[]>(
    `(grid) => [...(document.querySelector(grid)?.rows ?? [])].slice(1)
      .map((r) => [...r.cells].map((c) => c.innerText.replace(/\\s+/g, " ").trim()))
      .filter((c) => c.length >= 3)
      .map((c) => ({ type: c[1], related: c[2] }))`,
    sel.grid,
  );
}

/** The page shows this application's documents ("Your Application Id : …"). */
export async function onAttachedPage(page: PortalPage, applicationId: string): Promise<boolean> {
  if (!(await page.url()).includes("PressAttach")) return false;
  if (!(await waitFor(page, sel.grid, 20_000).catch(() => false)) && !(await waitFor(page, sel.add, 5_000).catch(() => false))) return false;
  const text = await page.evaluate<string>("() => document.body ? document.body.innerText : ''");
  return text.replace(/\s/g, "").includes(applicationId);
}

async function refusal(page: PortalPage): Promise<string | undefined> {
  const shown = await page.evaluate<string[]>(
    `() => [...document.querySelectorAll("[id*=lblMessage], [id*=lblmsg], .error, .text-danger")]
      .filter((e) => e.offsetParent !== null).map((e) => e.innerText.replace(/\\s+/g, " ").trim()).filter(Boolean)`,
  );
  const alerts = page.takeDialogs().filter((d) => d.kind === "alert").map((d) => d.message.trim());
  const all = [...alerts, ...shown];
  return all.length ? all.join(" ") : undefined;
}

const stop = (applicationId: string, detail: string) => new SubmissionStopped({ kind: "update_failed", applicationId, detail });

/** The Related Document options once the portal has filled them for this type (all carry its number). */
async function relatedListFor(page: PortalPage, category: number, timeoutMs = 20_000): Promise<Array<{ value: string; text: string }>> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const options = (await waitForOptions(page, sel.related, 1_000).catch(() => [])).filter((o) => o.text && !/^-+\s*select\s*-+$/i.test(o.text.trim()));
    if (options.length > 0 && options.every((o) => o.value === String(category))) return options;
    if (Date.now() > until) return [];
    await new Promise((r) => setTimeout(r, 300));
  }
}

/** Deletes every listed document, one row at a time (each Delete reloads the page). */
export async function deleteAll(page: PortalPage, applicationId: string): Promise<void> {
  for (let guard = 0; guard < 40; guard++) {
    const before = (await readAttached(page)).length;
    if (before === 0) return;
    await page.click(`${sel.grid} a[id*=lnbkDelete]`, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
    const after = (await readAttached(page)).length;
    if (after >= before) throw stop(applicationId, "a document on the portal couldn't be deleted");
  }
  throw stop(applicationId, "the portal kept listing documents after deleting them");
}

/** Adds one document: type, related document by name, file, information, Add. */
export async function addDocument(page: PortalPage, applicationId: string, slot: SlotId, path: string): Promise<void> {
  const target = ATTACH[slot];
  const label = slot.replace(/[_:-]/g, " ");
  const before = (await readAttached(page)).length;
  await choose(page, sel.category, String(target.category));
  // The related list is refilled a moment later by the portal; until then it still shows the previous
  // type's list (after an Add, the page comes back on the last choice, e.g. Address Proof → Adhar Card).
  // The new list is the one whose options all carry this type's number.
  const options = await relatedListFor(page, target.category);
  // Photo and Application Form hold one kind each: their only option, whatever its exact wording.
  const names = relatedOptionFor(slot, options.map((o) => o.text));
  const matches = options.filter((o) => names.includes(o.text));
  if (matches.length !== 1) throw stop(applicationId, matches.length ? `the portal lists several kinds that fit the ${label}` : `the portal has no place for the ${label}`);
  // By name: every option carries the same value (the type's number); the portal reads the name.
  const picked = await page.evaluate<boolean>(
    `([s, name]) => {
      const el = document.querySelector(s);
      const i = [...el.options].findIndex((o) => o.text.trim() === name);
      if (i < 0) return false;
      el.selectedIndex = i;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }`,
    [sel.related, matches[0]!.text.trim()],
  );
  const state = await page.evaluate<string>(`() => (document.querySelector("#CascadingDropAttach_ClientState") || {}).value || ""`);
  if (!picked || (state && !state.startsWith(`${target.category}:::`))) throw stop(applicationId, `the ${label} couldn't be chosen on the portal`);
  await page.setFiles(sel.file, [path]);
  await fill(page, sel.info, target.info);
  page.takeDialogs();
  await page.click(sel.add, { navigation: true, timeoutMs: LONG }).catch(() => undefined);
  const rows = await readAttached(page);
  const fits = (r: AttachedRow) => TYPE_NAMES[target.category]!.test(r.type) && (SINGLE_KIND.has(target.category) || target.related.test(r.related));
  if (rows.length !== before + 1 || !rows.some(fits)) {
    const refused = await refusal(page);
    throw stop(applicationId, refused ? `the portal didn't take the ${label}: ${refused}` : `the ${label} wasn't added`);
  }
}

/** Replace all (spec 0010): delete what's there, add the app's documents, check the list. */
export async function replaceDocuments(page: PortalPage, applicationId: string, files: Array<{ slot: SlotId; path: string }>): Promise<void> {
  await deleteAll(page, applicationId);
  for (const f of files) await addDocument(page, applicationId, f.slot, f.path);
  const rows = await readAttached(page);
  const all = files.every(
    (f) => rows.filter((r) => TYPE_NAMES[ATTACH[f.slot].category]!.test(r.type) && (SINGLE_KIND.has(ATTACH[f.slot].category) || ATTACH[f.slot].related.test(r.related))).length === 1,
  );
  if (rows.length !== files.length || !all) throw stop(applicationId, `the portal lists ${rows.length} documents, expected ${files.length}`);
}
