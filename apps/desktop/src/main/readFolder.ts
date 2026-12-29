import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ApplicantDetails, DocumentReport, FolderSlot, FolderView, SignatureBox, SlotId } from "@bc/contracts";
import { readFileNames, reportFromView, slotLabel } from "@bc/core";
import { prepareDocument, preparePhoto, type Prepared } from "./prepare.js";
import { checkScan } from "./signatures.js";

/**
 * Reads a linked folder (spec 0004): file names → slots, files prepared for the portal into the app's
 * own folder, the signature check on the application form, and the report for the server (slot ids
 * and counts only).
 */
export interface ReadResult {
  view: FolderView;
  report: DocumentReport;
}

export interface ReadOptions {
  applicantId: string;
  folder: string;
  details: ApplicantDetails;
  /** Where prepared copies go, e.g. <app data>/prepared. One sub-folder per applicant. */
  preparedRoot: string;
  now?: () => string;
}

/** Prepared results by file name + size + modified time, so unchanged files aren't prepared again. */
const cache = new Map<string, Prepared>();
/** Fingerprints of the source files' contents, by the same keys (spec 0025). */
const contentCache = new Map<string, string>();
const signatureCache = new Map<string, Awaited<ReturnType<typeof checkScan>>>();

async function exists(path: string) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export async function readApplicantFolder({ applicantId, folder, details, preparedRoot, now = () => new Date().toISOString() }: ReadOptions): Promise<ReadResult> {
  const readAt = now();
  if (!(await exists(folder))) {
    const view: FolderView = { applicantId, folder, found: false, slots: [], problems: [], readAt };
    return { view, report: reportFromView(view) };
  }

  const entries = await readdir(folder, { withFileTypes: true });
  const names = entries.filter((e) => e.isFile()).map((e) => e.name);
  const { slots: byName, problems } = readFileNames(names, { minor: details.minor });
  const preparedDir = join(preparedRoot, applicantId);
  await rm(preparedDir, { recursive: true, force: true });
  await mkdir(preparedDir, { recursive: true });

  const slots: FolderSlot[] = [];
  let signatures: FolderView["signatures"];
  const contents: string[] = [];

  for (const [slot, files] of Object.entries(byName) as Array<[SlotId, string[]]>) {
    const inputs = await Promise.all(
      files.map(async (name) => {
        const path = join(folder, name);
        const info = await stat(path);
        return { name, path, key: `${path}|${info.size}|${info.mtimeMs}` };
      }),
    );
    const key = `${slot}::${inputs.map((i) => i.key).join("::")}`;
    let prepared = cache.get(key);
    let bytesByName: Map<string, Uint8Array> | undefined;
    if (!prepared) {
      bytesByName = new Map(await Promise.all(inputs.map(async (i) => [i.name, new Uint8Array(await readFile(i.path))] as const)));
      const list = inputs.map((i) => ({ name: i.name, bytes: bytesByName!.get(i.name)! }));
      prepared = slot === "photo" ? await preparePhoto(list[0]!) : await prepareDocument(list, slotLabel(slot));
      cache.set(key, prepared);
      const hash = createHash("sha256").update(slot);
      for (const { bytes } of list) hash.update(createHash("sha256").update(bytes).digest());
      contentCache.set(key, hash.digest("hex"));
    }
    contents.push(contentCache.get(key)!);

    if (!prepared.ok) {
      slots.push({ slot, files, problem: prepared.message });
      continue;
    }
    await writeFile(join(preparedDir, `${slot.replace(":", "-")}.${prepared.type}`), prepared.bytes);
    slots.push({ slot, files, prepared: { type: prepared.type, bytes: prepared.bytes.length, pages: prepared.pages, ...(prepared.note ? { note: prepared.note } : {}) } });

    if (slot === "application_form") {
      const boxes: SignatureBox[] = details.minor ? ["old_name", "new_name", "guardian"] : ["old_name", "new_name"];
      const sigKey = `${key}|${boxes.join(",")}`;
      let check = signatureCache.get(sigKey);
      if (!check) {
        const first = inputs[0]!;
        const bytes = bytesByName?.get(first.name) ?? new Uint8Array(await readFile(first.path));
        check = await checkScan(first.name, bytes, boxes);
        signatureCache.set(sigKey, check);
      }
      signatures = { scan: check.scan, ...(check.problem ? { problem: check.problem } : {}), boxes: check.boxes };
    }
  }

  const view: FolderView = { applicantId, folder, found: true, slots: slots.sort((a, b) => a.slot.localeCompare(b.slot)), problems, ...(signatures ? { signatures } : {}), ...(contents.length ? { contents: createHash("sha256").update(contents.sort().join()).digest("hex") } : {}), readAt };
  return { view, report: reportFromView(view) };
}
