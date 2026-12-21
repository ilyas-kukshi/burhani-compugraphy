import type {
  ApplicantDetails,
  DocumentReport,
  SignatureBox,
  SignatureMark,
  SlotGroup,
  SlotId,
  WarningConfirmation,
  WarningRule,
} from "@bc/contracts";
import { SLOT_KINDS } from "@bc/contracts";
import { normalizeText } from "../applicant/normalize.js";
import { fingerprintOf } from "./fingerprints.js";

/**
 * Document checks (spec 0004). Blocking problems must be fixed; warnings must be confirmed by the
 * operator (recorded with who and when). Pure: the desktop app, the backend and the sample client all
 * use this, so they agree on what's missing.
 */
export type CheckStatus = "ok" | "problem" | "warning" | "confirmed" | "decide";

export interface DocumentCheck {
  id: string;
  label: string;
  status: CheckStatus;
  /** What's wrong and what to do; absent when ok. */
  message?: string;
  /** For warnings: what to confirm. */
  rule?: WarningRule;
  fingerprint?: string;
  /** For signature checks. */
  box?: SignatureBox;
  /** Who confirmed or marked it. */
  by?: string;
  /** Shown, but not needed to be ready (spec 0015: the signature check, until it's reliable). */
  optional?: boolean;
}

export interface DocumentsInput {
  details: ApplicantDetails;
  report: DocumentReport;
  confirmations: WarningConfirmation[];
  marks: SignatureMark[];
  /** A change to send to the portal: its attached-documents page takes only JPG (spec 0010). */
  updatingOnPortal?: boolean;
}

export interface DocumentsResult {
  checks: DocumentCheck[];
  /** Required checks only (not optional ones). */
  total: number;
  /** Required checks that are ok or confirmed. */
  checked: number;
  /** Everything passes or is confirmed. */
  complete: boolean;
}

/** "the affidavit", "the photo proof (Aadhaar)", "the application form". */
const documentName = (slot: SlotId) => {
  const [group, kind] = slot.split(":") as [SlotGroup, string | undefined];
  if (group === "legal" && kind) return `the ${kind.replace(/-/g, " ")}`;
  return `the ${group.replace(/_/g, " ")}${kind ? ` (${kind === "aadhaar" ? "Aadhaar" : kind.replace(/-/g, " ")})` : ""}`;
};
const listOf = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const inGroup = (slots: SlotId[], group: SlotGroup) => slots.filter((s) => s === group || s.startsWith(`${group}:`));
const kindOf = (slot: SlotId) => slot.split(":")[1]?.replace(/-/g, " ") ?? "";

const EXACTLY_ONE: Array<{ group: SlotGroup; label: string; missing: string }> = [
  { group: "photo", label: "Photo", missing: "No photo. Add photo.jpg." },
  { group: "photo_proof", label: "Photo proof", missing: "No photo proof. Add one named pp-aadhaar, pan, dl, voter or passport." },
  { group: "address_proof", label: "Address proof", missing: "No address proof. Add one named ap-aadhaar, ap-eb or ap-ration." },
];
const APPLICATION_FORM = { group: "application_form" as SlotGroup, label: "Application form", missing: "No signed application form. Add form.pdf or form.jpg." };

/** Rows for the documents uploaded besides the required ones (spec 0015), in the portal's order. */
const AGE_PROOF_LABEL: Record<string, string> = { "birth-certificate": "Age proof (birth certificate)", "lc-bonafide": "Age proof (LC / bonafide)" };
const capitalised = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
const extraRows = (slots: SlotId[]): DocumentCheck[] => [
  ...inGroup(slots, "age_proof").map((slot) => ({ id: slot, label: AGE_PROOF_LABEL[kindOf(slot).replace(/ /g, "-")] ?? capitalised(kindOf(slot)), status: "ok" as const })),
  ...SLOT_KINDS.legal.map((kind) => `legal:${kind}` as SlotId).filter((slot) => slots.includes(slot)).map((slot) => ({ id: slot, label: capitalised(kindOf(slot)), status: "ok" as const })),
];

const BOX_LABEL: Record<SignatureBox, string> = { old_name: "old-name", new_name: "new-name", guardian: "guardian's" };
const BOX_TITLE: Record<SignatureBox, string> = { old_name: "Old-name signature", new_name: "New-name signature", guardian: "Guardian's signature" };

/** The warning rules (checks 5–7). Each returns a message and the fingerprint of what it's about, or nothing. */
const RULES: Record<WarningRule, (d: ApplicantDetails, slots: SlotId[]) => { message: string; about: unknown } | undefined> = {
  no_legal_document: (_d, slots) =>
    inGroup(slots, "legal").length === 0 ? { message: "No legal document (affidavit, marriage certificate, leaving or birth certificate).", about: { legal: [] } } : undefined,
  minor_without_age_proof: (d, slots) =>
    d.minor && inGroup(slots, "age_proof").length === 0
      ? { message: "The applicant is a minor, but there's no age proof (birth certificate or LC/bonafide).", about: { minor: true, ageProof: [] } }
      : undefined,
  middle_name_without_affidavit: (d, slots) => {
    const before = normalizeText(d.oldName.middle ?? "");
    const after = normalizeText(d.newName.middle ?? "");
    // Spec 0015: a marriage certificate or a wedding card (which fills one of these places) is enough too.
    if (before === after || slots.includes("legal:affidavit") || slots.includes("legal:marriage-certificate")) return undefined;
    const show = (s: string) => s || "none";
    return {
      message: `The middle name changes (${show(before)} → ${show(after)}), but there's no affidavit, marriage certificate or wedding card.`,
      about: { before, after },
    };
  },
};

export function evaluateDocuments({ details, report, confirmations, marks, updatingOnPortal = false }: DocumentsInput): DocumentsResult {
  const checks: DocumentCheck[] = [];
  const slots = report.slots;

  for (const { group, label, missing } of [...EXACTLY_ONE, APPLICATION_FORM]) {
    if (group === "application_form") checks.push(...extraRows(slots));
    const found = inGroup(slots, group);
    if (found.length === 1) checks.push({ id: group, label, status: "ok" });
    else if (found.length === 0) checks.push({ id: group, label, status: "problem", message: missing });
    else checks.push({ id: group, label, status: "problem", message: `${found.length} ${label.toLowerCase()}s (${found.map(kindOf).join(", ")}). Keep one.` });
  }

  checks.push(
    report.fileProblems === 0
      ? { id: "files", label: "Files", status: "ok" }
      : { id: "files", label: "Files", status: "problem", message: report.fileProblems === 1 ? "1 file needs fixing (listed below)." : `${report.fileProblems} files need fixing (listed below).` },
  );

  const pdfs = (report.pdfSlots ?? []).filter((s) => slots.includes(s));
  if (updatingOnPortal && pdfs.length) {
    const names = pdfs.map(documentName);
    checks.push({
      id: "pdf_on_update",
      label: "For the update",
      status: "problem",
      message: `${listOf(names).replace(/^./, (c) => c.toUpperCase())} ${names.length === 1 ? "is a PDF" : "are PDFs"}. When updating, the portal takes only JPG: scan ${names.length === 1 ? "it" : "each"} as one JPG page.`,
    });
  }

  if (inGroup(slots, "application_form").length === 1) {
    const boxes: SignatureBox[] = details.minor ? ["old_name", "new_name", "guardian"] : ["old_name", "new_name"];
    for (const box of boxes) {
      const label = BOX_TITLE[box];
      const id = `signature:${box}`;
      const result = report.signatures?.boxes[box];
      const mark = report.signatures ? marks.find((m) => m.box === box && m.scan === report.signatures!.scan) : undefined;
      // Spec 0015: optional until the check is reliable on real forms (docs/backlog.md).
      const row = { id, label, box, optional: true };
      if (!report.signatures || result === undefined) checks.push({ ...row, status: "problem", message: "Not checked yet." });
      else if (result === "signed") checks.push({ ...row, status: "ok" });
      else if (result === "empty") checks.push({ ...row, status: "problem", message: `The ${BOX_LABEL[box]} signature is missing.` });
      else if (!mark) checks.push({ ...row, status: "decide", message: "The scan isn't clear here. Look at it and mark it Signed or Not signed." });
      else if (mark.signed) checks.push({ ...row, status: "ok", by: mark.by.name });
      else checks.push({ ...row, status: "problem", by: mark.by.name, message: `The ${BOX_LABEL[box]} signature is missing (marked by ${mark.by.name}).` });
    }
  }

  for (const rule of Object.keys(RULES) as WarningRule[]) {
    const hit = RULES[rule](details, slots);
    if (!hit) continue;
    const fingerprint = fingerprintOf({ rule, about: hit.about });
    const confirmed = confirmations.find((c) => c.rule === rule && c.fingerprint === fingerprint);
    checks.push({
      id: `warning:${rule}`,
      label: "Check",
      status: confirmed ? "confirmed" : "warning",
      message: hit.message,
      rule,
      fingerprint,
      ...(confirmed ? { by: confirmed.by.name } : {}),
    });
  }

  const required = checks.filter((c) => !c.optional);
  const checked = required.filter((c) => c.status === "ok" || c.status === "confirmed").length;
  return { checks, total: required.length, checked, complete: checked === required.length };
}
