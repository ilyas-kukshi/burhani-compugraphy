import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BrowserWindow } from "electron";
import { PDFDocument } from "pdf-lib";
import { DGPS_SERVICE_CHANGE_IN_NAME, DGPS_STATUS_URL } from "@bc/core";
import type { ApprovalFile, ApprovalPageAnswer, ApprovalSaved } from "../bridge.js";
import { approvalPageProblem, type PageSeen } from "./approvalCheck.js";
import { safeFileName } from "./gazette.js";

/**
 * Spec 0027: DGPS's "Check Application Status" page for one approved application, searched in a hidden window and
 * printed to PDF as the operator does by hand: A4, nothing at the edges, background colours off.
 */
const NO_ANSWER = "DGPS didn't answer. Try again later.";

export async function approvalPagePdf(applicationId: string, registrationNumber: string, { url = DGPS_STATUS_URL, timeoutMs = 30_000 } = {}): Promise<ApprovalPageAnswer> {
  if (!/^\d{10,30}$/.test(applicationId)) return { ok: false, reason: "That isn't an application ID.", stop: false };
  const win = new BrowserWindow({ show: false, width: 1100, height: 800, webPreferences: { partition: "persist:dgps", sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  const run = <T>(script: string) => win.webContents.executeJavaScript(script) as Promise<T>;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  try {
    const deadline = Date.now() + timeoutMs;
    const inTime = async <T>(p: Promise<T>): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("timed out")), Math.max(0, deadline - Date.now()))));
      try {
        return await Promise.race([p, late]);
      } finally {
        clearTimeout(timer);
      }
    };
    let seen: PageSeen | undefined;
    try {
      await inTime(win.loadURL(url));
      const searched = await inTime(
        run<boolean>(`(() => {
          const s = document.getElementById("ddlServiceName"), t = document.getElementById("txtApplicant"), b = document.getElementById("btnSearch");
          if (!s || !t || !b) return false;
          window.bcBeforeSearch = true;
          s.value = ${JSON.stringify(DGPS_SERVICE_CHANGE_IN_NAME)}; t.value = ${JSON.stringify(applicationId)};
          setTimeout(() => b.click(), 0);
          return true;
        })()`),
      );
      if (!searched) return { ok: false, reason: NO_ANSWER, stop: true };
      // The search loads the page again, with the result. Wait for that page and its pictures.
      while (!seen) {
        if (Date.now() > deadline) return { ok: false, reason: NO_ANSWER, stop: true };
        await new Promise((r) => setTimeout(r, 150));
        // A page being replaced can drop the question: ask again until the deadline.
        seen = await Promise.race([
          new Promise<undefined>((r) => setTimeout(() => r(undefined), 2_000)),
          run<PageSeen | undefined>(`(() => {
            const answered = document.getElementById("lblStatusMessage")?.textContent.trim();
            if ((window.bcBeforeSearch && !answered) || document.readyState !== "complete") return undefined;
            return {
              html: document.documentElement.outerHTML,
              applicationId: document.getElementById("txtApplicant")?.value ?? "",
              service: document.getElementById("ddlServiceName")?.value ?? "",
              picturesMissing: [...document.images].filter((i) => i.getAttribute("src") && i.checkVisibility({ visibilityProperty: true }) && !(i.complete && i.naturalWidth > 0)).length,
            };
          })()`).catch(() => undefined),
        ]);
      }
    } catch {
      return { ok: false, reason: NO_ANSWER, stop: true };
    }
    const problem = approvalPageProblem(seen, applicationId, registrationNumber);
    if (problem) return { ok: false, ...problem };
    const bytes = new Uint8Array(await win.webContents.printToPDF({ pageSize: "A4", landscape: false, printBackground: false, displayHeaderFooter: false }));
    if ((await PDFDocument.load(bytes)).getPageCount() !== 1) return { ok: false, reason: "DGPS's page didn't fit on one page. Print it from View on DGPS.", stop: false };
    return { ok: true, bytes };
  } catch (e) {
    console.error("Approval page:", e);
    return { ok: false, reason: "Couldn't make the PDF.", stop: false };
  } finally {
    win.destroy();
  }
}

/** The first of "name.pdf", "name 2.pdf"… not in the folder yet. */
function freeName(folder: string, name: string): string {
  const file = safeFileName(name);
  for (let n = 1; ; n++) {
    const path = join(folder, n === 1 ? file : file.replace(/\.pdf$/i, ` ${n}.pdf`));
    if (!existsSync(path)) return path;
  }
}

/**
 * Saves the PDFs: one per applicant in the chosen folder (replacing an earlier one), a copy in the applicant's own
 * folder when it's linked here, and the combined one under a new name. A file that can't be written (open in
 * another program) doesn't stop the others.
 */
export async function saveApprovalPages(
  folder: string,
  files: ApprovalFile[],
  combined: { name: string; bytes: Uint8Array } | undefined,
  folderOf: (applicantId: string) => Promise<string | undefined>,
): Promise<ApprovalSaved> {
  await mkdir(folder, { recursive: true });
  const write = (path: string, bytes: Uint8Array) => writeFile(path, new Uint8Array(bytes)).then(() => true, (e: unknown) => (console.error("Approval page:", e), false));
  const saved: ApprovalSaved = { savedIds: [], noCopyIds: [], combined: false };
  for (const f of files) {
    if (!/^\d{10,30}$/.test(f.applicationId)) throw new Error("That isn't an application ID.");
    if (!(await write(join(folder, safeFileName(f.name)), f.bytes))) continue;
    saved.savedIds.push(f.applicantId);
    const own = await folderOf(f.applicantId);
    const copied = own && existsSync(own) ? await write(join(own, `approval-${f.applicationId}.pdf`), f.bytes) : false;
    if (!copied) saved.noCopyIds.push(f.applicantId);
  }
  if (combined) saved.combined = await write(freeName(folder, combined.name), combined.bytes);
  return saved;
}
