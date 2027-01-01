import { SLOT_KINDS, type SlotGroup, type SlotId } from "@bc/contracts";

/**
 * Upload slots from file names (spec 0004; short forms spec 0008). Any case; spaces, hyphens and
 * underscores are the same; .jpg, .jpeg or .pdf; "-<n>" at the end numbers the pages. A name is an
 * optional group, then the document, spelled exactly as in the tables below. Unknown names are reported,
 * never guessed.
 */
/** Documents placed after the others: Aadhaar, birth certificate (spec 0008), wedding card (spec 0015). */
export type FlexibleDocument = "aadhaar" | "birth" | "wedding";

export type ParsedName =
  | { kind: "file"; slot: SlotId; page?: number }
  /** Aadhaar or birth certificate without a group: placed after the other files (spec 0008). */
  | { kind: "flexible"; document: FlexibleDocument; page?: number }
  | { kind: "ignored" }
  | { kind: "unknown"; reason: "name" | "type" };

export interface FileProblem {
  file?: string;
  slot?: SlotId;
  message: string;
}

export interface FolderNames {
  /** Each filled slot with its files, pages in order. Slots with problems are left out. */
  slots: Partial<Record<SlotId, string[]>>;
  problems: FileProblem[];
}

type GroupWithKinds = "photo_proof" | "address_proof" | "legal" | "age_proof";

/** Group short forms (spec 0008). */
const GROUP_NAMES: Record<GroupWithKinds, string[]> = {
  photo_proof: ["photo-proof", "pp", "id", "id-proof"],
  address_proof: ["address-proof", "ap", "addr", "add", "address"],
  legal: ["legal", "lgl"],
  age_proof: ["age-proof", "age", "agp"],
};

interface DocumentName {
  spellings: string[];
  /** Group → the slot kind in that group. */
  in: Partial<Record<GroupWithKinds, string>>;
  /** Without a group: one slot, or placed later (Aadhaar, birth certificate). */
  alone: SlotId | FlexibleDocument;
}

const AADHAAR = ["aadhaar", "aadhar", "adhaar", "adhar", "adhr", "aadhr", "adh", "uid", "uidai", "aadhaar-card"];

/** Document spellings (spec 0008 tables). The long names of spec 0004 are among them. */
const DOCUMENTS: DocumentName[] = [
  { spellings: AADHAAR, in: { photo_proof: "aadhaar", address_proof: "aadhaar" }, alone: "aadhaar" },
  { spellings: ["pan", "pan-card", "pancard"], in: { photo_proof: "pan" }, alone: "photo_proof:pan" },
  { spellings: ["driving-licence", "driving-license", "driving", "licence", "license", "dl"], in: { photo_proof: "driving-licence" }, alone: "photo_proof:driving-licence" },
  { spellings: ["election-card", "election", "voter", "voter-id", "voterid", "epic", "ec"], in: { photo_proof: "election-card" }, alone: "photo_proof:election-card" },
  { spellings: ["passport", "ppt"], in: { photo_proof: "passport" }, alone: "photo_proof:passport" },
  {
    spellings: ["electricity-bill", "electricity", "electric", "elec", "eb", "ebill", "light-bill", "lightbill", "bill", "mseb", "msedcl"],
    in: { address_proof: "electricity-bill" },
    alone: "address_proof:electricity-bill",
  },
  { spellings: ["ration-card", "ration", "rc"], in: { address_proof: "ration-card" }, alone: "address_proof:ration-card" },
  { spellings: ["affidavit", "aff", "affi", "afdvt", "affidavid", "afidavit", "affadavit"], in: { legal: "affidavit" }, alone: "legal:affidavit" },
  { spellings: ["marriage-certificate", "marriage", "mc", "mrg"], in: { legal: "marriage-certificate" }, alone: "legal:marriage-certificate" },
  { spellings: ["leaving-certificate", "leaving", "slc", "school-leaving", "lc"], in: { legal: "leaving-certificate" }, alone: "legal:leaving-certificate" },
  { spellings: ["birth-certificate", "birth", "bc", "birth-cert"], in: { legal: "birth-certificate", age_proof: "birth-certificate" }, alone: "birth" },
  { spellings: ["lc-bonafide", "bonafide", "bona-fide"], in: { age_proof: "lc-bonafide" }, alone: "age_proof:lc-bonafide" },
  { spellings: ["wc", "wedding", "wedding-card", "card"], in: {}, alone: "wedding" },
  { spellings: ["photo", "pic", "picture"], in: {}, alone: "photo" },
  { spellings: ["application-form", "form", "app-form", "appform", "application"], in: {}, alone: "application_form" },
];

const BY_SPELLING = new Map(DOCUMENTS.flatMap((d) => d.spellings.map((sp) => [sp, d] as const)));
/** Longest first, so "id-proof-pan" is read as "id-proof" + "pan", not "id" + "proof-pan". */
const GROUP_PREFIXES = (Object.entries(GROUP_NAMES) as Array<[GroupWithKinds, string[]]>)
  .flatMap(([group, names]) => names.map((name) => ({ group, prefix: `${name}-` })))
  .sort((a, b) => b.prefix.length - a.prefix.length);

type Target = { slot: SlotId } | { document: FlexibleDocument };

function target(base: string): Target | undefined {
  const alone = BY_SPELLING.get(base);
  if (alone) return alone.alone === "aadhaar" || alone.alone === "birth" || alone.alone === "wedding" ? { document: alone.alone } : { slot: alone.alone };
  for (const { group, prefix } of GROUP_PREFIXES) {
    if (!base.startsWith(prefix)) continue;
    const kind = BY_SPELLING.get(base.slice(prefix.length))?.in[group];
    if (kind) return { slot: `${group}:${kind}` as SlotId };
  }
  return undefined;
}

/** System files, and the receipts and approval pages the app itself saves in the folder (specs 0025, 0027). */
const IGNORED = /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$|^receipt-\d+\.(pdf|html)$|^approval-\d+\.pdf$/i;
const EXTENSION = /\.(jpe?g|pdf)$/i;

const normalise = (base: string) =>
  base
    .toLowerCase()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "");

export function parseFileName(name: string): ParsedName {
  if (IGNORED.test(name)) return { kind: "ignored" };
  const dot = name.lastIndexOf(".");
  const base = normalise(dot > 0 ? name.slice(0, dot) : name);
  const pageMatch = /^(.*)-(\d+)$/.exec(base);
  const whole = target(base);
  const paged = whole ? undefined : pageMatch ? target(pageMatch[1]!) : undefined;
  const found = whole ?? paged;
  if (!found) return { kind: "unknown", reason: "name" };
  if (!EXTENSION.test(name)) return { kind: "unknown", reason: "type" };
  const page = paged ? { page: Number(pageMatch![2]) } : {};
  return "slot" in found ? { kind: "file", slot: found.slot, ...page } : { kind: "flexible", document: found.document, ...page };
}

/** "photo proof (driving licence)", "application form". */
export function slotLabel(slot: SlotId): string {
  const [group, kind] = slot.split(":") as [SlotGroup, string | undefined];
  const name = group.replace(/_/g, " ");
  return kind ? `${name} (${kind.replace(/-/g, " ")})` : name;
}

/** Name for messages: "affidavit", "photo", "photo proof (driving licence)": a section can hold several (spec 0026). */
const shortName = (slot: SlotId) => {
  const [group, kind] = slot.split(":") as [SlotGroup, string | undefined];
  return group === "legal" && kind ? kind.replace(/-/g, " ") : slotLabel(slot);
};

export function readFileNames(names: string[], { minor = false }: { minor?: boolean } = {}): FolderNames {
  const problems: FileProblem[] = [];
  const bySlot = new Map<SlotId, Array<{ name: string; page?: number }>>();
  const flexible = new Map<FlexibleDocument, Array<{ name: string; page?: number }>>();
  for (const name of [...names].sort()) {
    const parsed = parseFileName(name);
    if (parsed.kind === "ignored") continue;
    if (parsed.kind === "flexible") {
      flexible.set(parsed.document, [...(flexible.get(parsed.document) ?? []), { name, ...(parsed.page !== undefined ? { page: parsed.page } : {}) }]);
      continue;
    }
    if (parsed.kind === "unknown") {
      problems.push({
        file: name,
        message: parsed.reason === "type" ? `${name} isn't a JPG or PDF. Save it as JPG or PDF.` : `${name} isn't a name the app knows. Rename it to the slot it's for.`,
      });
      continue;
    }
    const list = bySlot.get(parsed.slot) ?? [];
    list.push({ name, ...(parsed.page !== undefined ? { page: parsed.page } : {}) });
    bySlot.set(parsed.slot, list);
  }

  // Spec 0026: a plain Aadhaar goes in both proofs, except an Aadhaar place another file already takes.
  const aadhaar = flexible.get("aadhaar");
  if (aadhaar) {
    const into = (["photo_proof:aadhaar", "address_proof:aadhaar"] as const).filter((slot) => !bySlot.has(slot));
    if (into.length === 0) {
      for (const f of aadhaar) problems.push({ file: f.name, message: `${f.name} isn't needed: the Aadhaar is already there as photo proof and address proof. Remove it.` });
    }
    for (const slot of into) bySlot.set(slot, [...aadhaar]);
  }
  // Spec 0008: a birth certificate is the legal document, and a minor's age proof when no other file is.
  const birth = flexible.get("birth");
  if (birth) {
    const ageProof = minor && ![...bySlot.keys()].some((slot) => slot.startsWith("age_proof:"));
    bySlot.set("legal:birth-certificate", [...(bySlot.get("legal:birth-certificate") ?? []), ...birth]);
    if (ageProof) bySlot.set("age_proof:birth-certificate", [...birth]);
  }

  // Spec 0015: the portal has no wedding card place; it goes where no marriage certificate or affidavit file does.
  const wedding = flexible.get("wedding");
  if (wedding) {
    const into = (["legal:marriage-certificate", "legal:affidavit"] as const).find((slot) => !bySlot.has(slot));
    if (into) bySlot.set(into, [...wedding]);
    else for (const f of wedding) problems.push({ file: f.name, message: `${f.name} isn't needed: the marriage certificate and affidavit are already there. Remove it.` });
  }

  const slots: Partial<Record<SlotId, string[]>> = {};
  for (const [slot, files] of bySlot) {
    const label = shortName(slot);
    const numbered = files.filter((f) => f.page !== undefined);
    const plain = files.filter((f) => f.page === undefined);
    const list = (fs: Array<{ name: string }>) => fs.map((f) => f.name).join(", ");

    if (slot === "photo" && numbered.length > 0) {
      problems.push({ slot, message: "The photo must be a single file named photo.jpg." });
      continue;
    }
    if (plain.length > 0 && numbered.length > 0) {
      problems.push({ slot, message: `The ${label} has both numbered and unnumbered files: ${list([...plain, ...numbered])}. Number every page.` });
      continue;
    }
    if (plain.length > 1) {
      problems.push({ slot, message: `Two files for the ${label}: ${list(plain)}. Keep one.` });
      continue;
    }
    if (plain.length === 1) {
      slots[slot] = [plain[0]!.name];
      continue;
    }
    numbered.sort((a, b) => a.page! - b.page!);
    const pages = new Map<number, string[]>();
    for (const f of numbered) pages.set(f.page!, [...(pages.get(f.page!) ?? []), f.name]);
    const repeated = [...pages].find(([, fs]) => fs.length > 1);
    if (repeated) {
      problems.push({ slot, message: `Two files for page ${repeated[0]} of the ${label}: ${repeated[1].join(", ")}. Keep one.` });
      continue;
    }
    const last = Math.max(...pages.keys());
    const missing = Array.from({ length: last }, (_, i) => i + 1).find((n) => !pages.has(n));
    if (missing !== undefined) {
      problems.push({ slot, message: `Page ${missing} of the ${label} is missing.` });
      continue;
    }
    slots[slot] = numbered.map((f) => f.name);
  }
  return { slots, problems };
}

/** Whether a slot's files are a wedding card (spec 0015), which the portal takes in another document's place. */
export function weddingCardIn(files: string[]): boolean {
  if (files.length === 0) return false;
  return files.every((name) => {
    const parsed = parseFileName(name);
    return parsed.kind === "flexible" && parsed.document === "wedding";
  });
}
