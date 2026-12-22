/**
 * Reasons for a change of name, suggested while the operator types (spec 0017). Written as they print
 * on the form: block letters, letters and spaces only, inside the reason's limit.
 */
import { REASON_MAX } from "./validate.js";

const PARTS = ["FIRST NAME", "MIDDLE NAME", "SURNAME"] as const;
type Part = (typeof PARTS)[number];

/** Every combination of name parts, single ones first. */
const COMBINATIONS: Part[][] = [
  ["FIRST NAME"],
  ["MIDDLE NAME"],
  ["SURNAME"],
  ["FIRST NAME", "MIDDLE NAME"],
  ["FIRST NAME", "SURNAME"],
  ["MIDDLE NAME", "SURNAME"],
  ["FIRST NAME", "MIDDLE NAME", "SURNAME"],
];
const written = (parts: Part[]) => parts.join(" AND ");
const EACH = COMBINATIONS.map(written);

const CAUSES = [
  "MARRIAGE",
  "DIVORCE",
  "REMARRIAGE",
  "DEATH OF HUSBAND",
  "ADOPTION",
  "CHANGE IN RELIGION",
  "CHANGE IN GENDER",
  "NUMEROLOGY",
  "ASTROLOGY",
  "PERSONAL REASONS",
  "FAMILY REASONS",
];
const DOCUMENTS = [
  "AADHAAR CARD",
  "PAN CARD",
  "PASSPORT",
  "VOTER ID",
  "DRIVING LICENCE",
  "BIRTH CERTIFICATE",
  "SCHOOL LEAVING CERTIFICATE",
  "MARRIAGE CERTIFICATE",
  "ALL DOCUMENTS",
];
const ADDED_OR_REMOVED = ["MIDDLE NAME", "SURNAME", "MIDDLE NAME AND SURNAME", "FATHER NAME", "HUSBAND NAME", "MOTHER NAME"];

const corrections = [...EACH, "NAME"].map((p) => `SPELL CORRECTION IN ${p}`);
const changes = ["NAME", ...EACH].map((p) => `CHANGE IN ${p}`);
const both = COMBINATIONS.flatMap((corrected) =>
  COMBINATIONS.filter((changed) => !changed.some((p) => corrected.includes(p))).map(
    (changed) => `SPELL CORRECTION IN ${written(corrected)} AND CHANGE IN ${written(changed)}`,
  ),
);

/** Every ready-made reason. */
export const REASONS: readonly string[] = [
  ...corrections,
  ...changes,
  ...both,
  ...ADDED_OR_REMOVED.map((p) => `ADDITION OF ${p}`),
  ...ADDED_OR_REMOVED.map((p) => `REMOVAL OF ${p}`),
  "FULL NAME IN PLACE OF INITIALS",
  "INITIALS EXPANDED IN NAME",
  "CHANGE IN ORDER OF NAME",
  "FIRST NAME AND SURNAME INTERCHANGED",
  "CORRECTION OF SPACING IN NAME",
  ...CAUSES.map((c) => `DUE TO ${c}`),
  "CHANGE IN RELIGION",
  "CHANGE IN GENDER",
  "TAKING HUSBAND NAME AFTER MARRIAGE",
  "KEEPING MAIDEN NAME AFTER MARRIAGE",
  "RETURNING TO MAIDEN NAME AFTER DIVORCE",
  ...CAUSES.flatMap((c) => changes.map((change) => `${change} DUE TO ${c}`)),
  ...DOCUMENTS.flatMap((d) => corrections.map((correction) => `${correction} AS PER ${d}`)),
];
const LISTED = new Set(REASONS);

/** The most common ones, offered before anything is typed. */
export const COMMON_REASONS: readonly string[] = [
  "CHANGE IN NAME",
  "CHANGE IN FIRST NAME",
  "CHANGE IN MIDDLE NAME",
  "CHANGE IN SURNAME",
  "DUE TO MARRIAGE",
  "SPELL CORRECTION IN FIRST NAME",
  "SPELL CORRECTION IN MIDDLE NAME",
  "SPELL CORRECTION IN FIRST NAME AND MIDDLE NAME",
  "SPELL CORRECTION IN SURNAME",
  "CHANGE IN RELIGION",
];

/** Other words people type, and the word the reasons use. */
const OTHER_WORDS: ReadonlyArray<[typed: string, used: string]> = [
  ["LAST", "SURNAME"],
  ["FAMILY", "SURNAME"],
  ["SECOND", "MIDDLE"],
  ["FATHER", "MIDDLE"],
  ["HUSBAND", "MIDDLE"],
  ["GIVEN", "FIRST"],
  ["SPELLING", "SPELL"],
  ["CORRECTION", "SPELL"],
  ["WEDDING", "MARRIAGE"],
  ["MARRIED", "MARRIAGE"],
  ["ADHAR", "AADHAAR"],
  ["AADHAR", "AADHAAR"],
  ["ADD", "ADDITION"],
  ["REMOVE", "REMOVAL"],
  ["DELETE", "REMOVAL"],
  ["LICENSE", "LICENCE"],
];

const wordsOf = (text: string) => text.split(/[^A-Z0-9]+/).filter(Boolean);

/** Those containing every typed word, in any order: matches on the word itself before other words for it. */
function containing(typed: string[], reasons: readonly string[]): string[] {
  if (typed.length === 0) return [];
  const exact: string[] = [];
  const other: string[] = [];
  for (const reason of reasons) {
    const words = wordsOf(reason);
    const itself = (t: string) => words.some((w) => w.startsWith(t));
    const byOther = (t: string) => OTHER_WORDS.some(([from, to]) => from.startsWith(t) && words.includes(to));
    if (typed.every(itself)) exact.push(reason);
    else if (typed.every((t) => itself(t) || byOther(t))) other.push(reason);
  }
  return [...exact, ...other];
}

/** Length in words, with SURNAME and a plain NAME counted like FIRST NAME, so the three parts stay in order. */
const sizeOf = (reason: string) => wordsOf(reason).length + (reason.match(/SURNAME|IN NAME/g)?.length ?? 0);

/** What can follow `head`, leaving out the parts, cause and document it already has. */
function continuations(head: string): string[] {
  const free = COMBINATIONS.filter((parts) => !parts.some((p) => head.includes(p)));
  const each = free.map(written);
  const optional = free.filter((parts) => parts.length === 1 && parts[0] !== "FIRST NAME").map(written);
  return [
    ...(head.endsWith("NAME") ? each.map((p) => `AND ${p}`) : []),
    ...each.map((p) => `AND CHANGE IN ${p}`),
    ...each.map((p) => `AND SPELL CORRECTION IN ${p}`),
    ...optional.flatMap((p) => [`AND ADDITION OF ${p}`, `AND REMOVAL OF ${p}`]),
    ...(/\bDUE TO\b/.test(head) ? [] : CAUSES.map((c) => `DUE TO ${c}`)),
    ...(/\bAS PER\b/.test(head) ? [] : DOCUMENTS.map((d) => `AS PER ${d}`)),
  ];
}

const JOINING = /^(AND|DUE|AS)$/;

/** Ways to finish the last piece of the text, keeping everything before it. */
function carriedOn(text: string): string[] {
  const found: string[] = [];
  // From the last word back to the joining word that begins the piece.
  for (let i = text.trimEnd().lastIndexOf(" "); i > 0; i = text.lastIndexOf(" ", i - 1)) {
    const head = text.slice(0, i);
    const rest = text.slice(i + 1);
    if (wordsOf(head).length < 2) break;
    const [first = "", ...more] = wordsOf(rest);
    const next = continuations(head);
    found.push(...next.filter((c) => c.startsWith(rest)).map((c) => `${head} ${c}`));
    if (JOINING.test(first)) {
      found.push(...containing(more, next.filter((c) => c.startsWith(`${first} `))).map((c) => `${head} ${c}`));
      break;
    }
  }
  return found;
}

/** Whether the text is a finished reason: a ready-made one, or one carried on to the end of a piece. */
export function isFinishedReason(typed: string): boolean {
  const text = typed.toUpperCase().replace(/\s+/g, " ").trim();
  return LISTED.has(text) || carriedOn(text).includes(text);
}

/**
 * Suggestions for what's typed so far, best first. Each is the whole text it would leave in the field.
 */
export function suggestReasons(typed: string): string[] {
  const text = typed.toUpperCase().replace(/\s+/g, " ").trimStart();
  const bare = text.trimEnd();
  if (!bare) return [...COMMON_REASONS];
  const next = [
    ...REASONS.filter((r) => r.startsWith(text)),
    ...carriedOn(text),
    ...(LISTED.has(bare) ? continuations(bare).map((c) => `${bare} ${c}`) : []),
  ].sort((a, b) => sizeOf(a) - sizeOf(b));
  const all = new Set([...next, ...containing(wordsOf(bare), REASONS)]);
  return [...all].filter((r) => r !== bare && r.length <= REASON_MAX);
}
