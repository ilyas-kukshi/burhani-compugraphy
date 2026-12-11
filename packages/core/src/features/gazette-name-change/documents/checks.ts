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
}

export interface DocumentsInput {
  details: ApplicantDetails;
  report: DocumentReport;
  confirmations: WarningConfirmation[];
  marks: SignatureMark[];
}

export interface DocumentsResult {
  checks: DocumentCheck[];
  total: number;
  /** ok + confirmed. */
  checked: number;
  /** Everything passes or is confirmed. */
  complete: boolean;
}

const inGroup = (slots: SlotId[], group: SlotGroup) => slots.filter((s) => s === group || s.startsWith(`${group}:`));
const kindOf = (slot: SlotId) => slot.split(":")[1]?.replace(/-/g, " ") ?? "";

const EXACTLY_ONE: Array<{ group: SlotGroup; label: string; missing: string }> = [
  { group: "photo", label: "Photo", missing: "No photo. Add photo.jpg." },
  { group: "photo_proof", label: "Photo proof", missing: "No photo proof. Add one named photo-proof-aadhaar (or -pan, -driving-licence, -election-card, -passport)." },
  { group: "address_proof", label: "Address proof", missing: "No address proof. Add one named address-proof-aadhaar (or -electricity-bill, -ration-card)." },
  { group: "application_form", label: "Application form", missing: "No signed application form. Add application-form.pdf or .jpg." },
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
    if (before === after || slots.includes("legal:affidavit")) return undefined;
    const show = (s: string) => s || "none";
    return { message: `The middle name changes (${show(before)} → ${show(after)}), but there's no affidavit.`, about: { before, after } };
  },
};

export function evaluateDocuments({ details, report, confirmations, marks }: DocumentsInput): DocumentsResult {
  const checks: DocumentCheck[] = [];
  const slots = report.slots;

  for (const { group, label, missing } of EXACTLY_ONE) {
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

  if (inGroup(slots, "application_form").length === 1) {
    const boxes: SignatureBox[] = details.minor ? ["old_name", "new_name", "guardian"] : ["old_name", "new_name"];
    for (const box of boxes) {
      const label = BOX_TITLE[box];
      const id = `signature:${box}`;
      const result = report.signatures?.boxes[box];
      const mark = report.signatures ? marks.find((m) => m.box === box && m.scan === report.signatures!.scan) : undefined;
      if (!report.signatures || result === undefined) checks.push({ id, label, status: "problem", box, message: "Not checked yet." });
      else if (result === "signed") checks.push({ id, label, status: "ok", box });
      else if (result === "empty") checks.push({ id, label, status: "problem", box, message: `The ${BOX_LABEL[box]} signature is missing.` });
      else if (!mark) checks.push({ id, label, status: "decide", box, message: "The scan isn't clear here. Look at it and mark it Signed or Not signed." });
      else if (mark.signed) checks.push({ id, label, status: "ok", box, by: mark.by.name });
      else checks.push({ id, label, status: "problem", box, by: mark.by.name, message: `The ${BOX_LABEL[box]} signature is missing (marked by ${mark.by.name}).` });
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

  const checked = checks.filter((c) => c.status === "ok" || c.status === "confirmed").length;
  return { checks, total: checks.length, checked, complete: checked === checks.length };
}
