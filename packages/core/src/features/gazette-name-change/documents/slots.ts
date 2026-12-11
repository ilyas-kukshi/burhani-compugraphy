import { SLOT_KINDS, type SlotGroup, type SlotId } from "@bc/contracts";

/**
 * Upload slots from file names (spec 0004, feature notes "Documents"). Any case; spaces, hyphens and
 * underscores are the same; .jpg, .jpeg or .pdf; "-<n>" at the end numbers the pages. Unknown names
 * are reported, never guessed.
 */
export type ParsedName =
  | { kind: "file"; slot: SlotId; page?: number }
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

const GROUP_PREFIX: Record<SlotGroup, string> = {
  photo: "photo",
  photo_proof: "photo-proof",
  address_proof: "address-proof",
  legal: "legal",
  age_proof: "age-proof",
  application_form: "application-form",
};

/** Every slot, keyed by its normalised file name (e.g. "photo-proof-aadhaar"). */
const BY_NAME: Map<string, SlotId> = new Map(
  (Object.keys(SLOT_KINDS) as SlotGroup[]).flatMap((group) => {
    const kinds = SLOT_KINDS[group] as readonly string[];
    return kinds.length === 0
      ? [[GROUP_PREFIX[group], group as SlotId] as const]
      : kinds.map((kind) => [`${GROUP_PREFIX[group]}-${kind}`, `${group}:${kind}` as SlotId] as const);
  }),
);

const IGNORED = /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$/i;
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
  const known = BY_NAME.get(base) ?? (pageMatch ? BY_NAME.get(pageMatch[1]!) : undefined);
  if (!known) return { kind: "unknown", reason: "name" };
  if (!EXTENSION.test(name)) return { kind: "unknown", reason: "type" };
  if (BY_NAME.get(base)) return { kind: "file", slot: known };
  return { kind: "file", slot: known, page: Number(pageMatch![2]) };
}

/** "photo proof (driving licence)", "application form". */
export function slotLabel(slot: SlotId): string {
  const [group, kind] = slot.split(":") as [SlotGroup, string | undefined];
  const name = group.replace(/_/g, " ");
  return kind ? `${name} (${kind.replace(/-/g, " ")})` : name;
}

/** Short name for messages: "affidavit", "photo", "photo proof". */
const shortName = (slot: SlotId) => {
  const [group, kind] = slot.split(":") as [SlotGroup, string | undefined];
  return group === "legal" && kind ? kind.replace(/-/g, " ") : group.replace(/_/g, " ");
};

export function readFileNames(names: string[]): FolderNames {
  const problems: FileProblem[] = [];
  const bySlot = new Map<SlotId, Array<{ name: string; page?: number }>>();
  for (const name of [...names].sort()) {
    const parsed = parseFileName(name);
    if (parsed.kind === "ignored") continue;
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
