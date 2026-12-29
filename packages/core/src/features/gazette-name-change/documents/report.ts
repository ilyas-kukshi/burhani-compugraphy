import {
  SIGNATURE_BOXES,
  SLOT_KINDS,
  WARNING_RULES,
  type ConfirmWarningRequest,
  type DocumentReport,
  type FolderView,
  type MarkSignatureRequest,
  type SlotGroup,
  type SlotId,
} from "@bc/contracts";

/**
 * Strict checks on what the desktop app sends (spec 0004): only the known fields, slot ids, counts and
 * hashes. Anything else is refused, so no file names, paths or images can reach the server.
 */
export const KNOWN_SLOTS: ReadonlySet<string> = new Set<SlotId>(
  (Object.keys(SLOT_KINDS) as SlotGroup[]).flatMap((g) => {
    const kinds = SLOT_KINDS[g] as readonly string[];
    return (kinds.length ? kinds.map((k) => `${g}:${k}`) : [g]) as SlotId[];
  }),
);

const HASH = /^[0-9a-f]{16,64}$/;
const RESULTS = new Set(["signed", "empty", "unclear"]);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const onlyKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));

/** Why a document report isn't acceptable, or undefined if it is. */
export function reportProblem(value: unknown): string | undefined {
  if (!isObject(value) || !onlyKeys(value, ["folderFound", "slots", "fileProblems", "pdfSlots", "signatures", "contents"])) return "Unexpected fields in the report.";
  if (typeof value.folderFound !== "boolean") return "folderFound must be true or false.";
  if (!Array.isArray(value.slots) || value.slots.some((s) => typeof s !== "string" || !KNOWN_SLOTS.has(s)) || new Set(value.slots).size !== value.slots.length)
    return "slots must be known slot ids, each once.";
  if (value.pdfSlots !== undefined) {
    const slots = value.slots as string[];
    if (!Array.isArray(value.pdfSlots) || value.pdfSlots.some((s) => typeof s !== "string" || !slots.includes(s)) || new Set(value.pdfSlots).size !== value.pdfSlots.length)
      return "pdfSlots must be reported slots, each once.";
  }
  if (!Number.isInteger(value.fileProblems) || (value.fileProblems as number) < 0 || (value.fileProblems as number) > 1000) return "fileProblems must be a count.";
  if (value.contents !== undefined && (typeof value.contents !== "string" || !HASH.test(value.contents))) return "contents must be a hash.";
  if (value.signatures !== undefined) {
    const s = value.signatures;
    if (!isObject(s) || !onlyKeys(s, ["scan", "boxes"]) || typeof s.scan !== "string" || !HASH.test(s.scan)) return "signatures.scan must be a hash.";
    if (!isObject(s.boxes) || !Object.entries(s.boxes).every(([k, v]) => (SIGNATURE_BOXES as readonly string[]).includes(k) && RESULTS.has(v as string)))
      return "signatures.boxes must map known boxes to signed, empty or unclear.";
  }
  return undefined;
}

export const isDocumentReport = (value: unknown): value is DocumentReport => reportProblem(value) === undefined;

export function confirmationProblem(value: unknown): string | undefined {
  if (!isObject(value) || !onlyKeys(value, ["rule", "fingerprint"])) return "Unexpected fields.";
  if (!(WARNING_RULES as readonly string[]).includes(value.rule as string)) return "Unknown rule.";
  if (typeof value.fingerprint !== "string" || !HASH.test(value.fingerprint)) return "fingerprint must be a hash.";
  return undefined;
}

export const isConfirmation = (value: unknown): value is ConfirmWarningRequest => confirmationProblem(value) === undefined;

export function signatureMarkProblem(value: unknown): string | undefined {
  if (!isObject(value) || !onlyKeys(value, ["box", "scan", "signed"])) return "Unexpected fields.";
  if (!(SIGNATURE_BOXES as readonly string[]).includes(value.box as string)) return "Unknown signature box.";
  if (typeof value.scan !== "string" || !HASH.test(value.scan)) return "scan must be a hash.";
  if (typeof value.signed !== "boolean") return "signed must be true or false.";
  return undefined;
}

export const isSignatureMark = (value: unknown): value is MarkSignatureRequest => signatureMarkProblem(value) === undefined;

/** The report for the server from what the desktop app found (slot ids, counts, signature results). */
export function reportFromView(view: FolderView): DocumentReport {
  if (!view.found) return { folderFound: false, slots: [], fileProblems: 0 };
  return {
    folderFound: true,
    slots: view.slots
      .filter((s) => s.prepared)
      .map((s) => s.slot)
      .sort(),
    fileProblems: view.problems.length + view.slots.filter((s) => s.problem).length,
    ...(() => {
      const pdfSlots = view.slots.filter((s) => s.prepared?.type === "pdf").map((s) => s.slot).sort();
      return pdfSlots.length ? { pdfSlots } : {};
    })(),
    ...(view.contents ? { contents: view.contents } : {}),
    ...(view.signatures
      ? { signatures: { scan: view.signatures.scan, boxes: Object.fromEntries(Object.entries(view.signatures.boxes).map(([b, r]) => [b, r!.result])) } }
      : {}),
  };
}
