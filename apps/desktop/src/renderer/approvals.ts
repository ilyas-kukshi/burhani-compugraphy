import type { ApprovalPagesResult, ApprovalRequest } from "@bc/ui";
import { PDFDocument } from "pdf-lib";
import type { ApprovalFile, DesktopBridge } from "../bridge";

const today = () => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
const people = (n: number) => `${n} applicant${n === 1 ? "" : "s"}`;
const serialNumber = (r: ApprovalRequest) => Number(/\d+$/.exec(r.serial ?? "")?.[0] ?? Infinity);

/** Joins one-page PDFs, in order. */
async function joined(files: ApprovalFile[]): Promise<Uint8Array> {
  const all = await PDFDocument.create();
  for (const f of files) {
    const one = await PDFDocument.load(f.bytes);
    for (const p of await all.copyPages(one, one.getPageIndices())) all.addPage(p);
  }
  return all.save();
}

/**
 * Spec 0027: DGPS's approval page for each applicant, one at a time with a short pause. Stops when DGPS stops
 * answering; what was made by then is still saved.
 */
export async function makeApprovalPages(
  bridge: Pick<DesktopBridge["portal"], "gazetteChooseFolder" | "approvalPage" | "approvalSave">,
  requests: ApprovalRequest[],
  progress: (message: string) => void,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<ApprovalPagesResult | undefined> {
  const folder = await bridge.gazetteChooseFolder();
  if (!folder) return undefined;
  const ordered = [...requests].sort((a, b) => serialNumber(a) - serialNumber(b) || 0);
  const problems: ApprovalPagesResult["problems"] = [];
  const problem = (r: ApprovalRequest, reason: string) => problems.push({ name: r.name, registrationNumber: r.registrationNumber, reason });
  const files: ApprovalFile[] = [];
  for (const [i, r] of ordered.entries()) {
    if (i > 0) await pause(400);
    progress(`Getting approval page ${i + 1} of ${ordered.length}…`);
    const answer = await bridge.approvalPage(r.applicationId, r.registrationNumber);
    if (answer.ok) {
      files.push({ applicantId: r.id, applicationId: r.applicationId, name: [r.serial, r.name, r.registrationNumber].filter(Boolean).join(" - "), bytes: answer.bytes });
      continue;
    }
    problem(r, answer.reason);
    if (answer.stop) {
      for (const rest of ordered.slice(i + 1)) problem(rest, "Not tried, as DGPS stopped answering.");
      break;
    }
  }
  if (!files.length) return { folder, made: 0, madeIds: [], files: 0, problems, noCopy: 0 };
  progress("Saving…");
  // For one applicant alone, their own PDF is enough.
  const combined = files.length > 1 ? { name: `Approval pages ${today()} - ${people(files.length)}`, bytes: await joined(files) } : undefined;
  const saved = await bridge.approvalSave(folder, files, combined);
  const inFolder = new Set(saved.savedIds);
  for (const r of ordered) if (files.some((f) => f.applicantId === r.id) && !inFolder.has(r.id)) problem(r, "Couldn't save the PDF. If it's open in another program, close it and try again.");
  return {
    folder,
    made: saved.savedIds.length,
    madeIds: saved.savedIds,
    files: saved.savedIds.length + (saved.combined ? 1 : 0),
    problems,
    noCopy: saved.noCopyIds.length,
    ...(combined && !saved.combined ? { combinedFailed: true } : {}),
  };
}
