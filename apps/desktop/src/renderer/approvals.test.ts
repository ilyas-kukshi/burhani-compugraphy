// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import type { ApprovalFile, ApprovalPageAnswer } from "../bridge";
import { makeApprovalPages } from "./approvals";

// Spec 0027. Each made-up applicant's page has its own width, to tell them apart in the combined PDF.
const request = (n: number) => ({ id: `a${n}`, applicationId: `265199000000000090000${n}`, registrationNumber: `M-2650000${n}`, name: `NEW NAME ${n}`, serial: `Gazz-${n}` });
async function page(n: number) {
  const doc = await PDFDocument.create();
  doc.addPage([500 + n, 800]);
  return doc.save();
}
function setup(answer: (n: number) => ApprovalPageAnswer | undefined = () => undefined, folder: string | undefined = "/out") {
  const saves: { files: ApprovalFile[]; combined: { name: string; bytes: Uint8Array } | undefined }[] = [];
  const bridge = {
    gazetteChooseFolder: async () => folder,
    approvalPage: vi.fn(async (id: string): Promise<ApprovalPageAnswer> => answer(Number(id.at(-1))) ?? { ok: true, bytes: await page(Number(id.at(-1))) }),
    approvalSave: vi.fn(async (_f: string, files: ApprovalFile[], combined: { name: string; bytes: Uint8Array } | undefined) => {
      saves.push({ files, combined });
      return { savedIds: files.map((f) => f.applicantId), noCopyIds: ["a2"], combined: Boolean(combined) };
    }),
  };
  const messages: string[] = [];
  return { bridge, saves, messages, run: (ns: number[]) => makeApprovalPages(bridge, ns.map(request), (m) => messages.push(m), async () => {}) };
}

describe("making approval pages", () => {
  it("one PDF each and one combined, in Sr. No. order", async () => {
    const { run, saves, messages } = setup();
    expect(await run([3, 1, 2])).toEqual({ folder: "/out", made: 3, madeIds: ["a1", "a2", "a3"], files: 4, problems: [], noCopy: 1 });
    expect(saves[0]!.files.map((f) => f.name)).toEqual(["Gazz-1 - NEW NAME 1 - M-26500001", "Gazz-2 - NEW NAME 2 - M-26500002", "Gazz-3 - NEW NAME 3 - M-26500003"]);
    expect(saves[0]!.combined!.name).toMatch(/^Approval pages \d+ \w+ \d{4} - 3 applicants$/);
    expect((await PDFDocument.load(saves[0]!.combined!.bytes)).getPages().map((p) => p.getWidth())).toEqual([501, 502, 503]);
    expect(messages).toContain("Getting approval page 2 of 3…");
  });
  it("one applicant: no combined file", async () => {
    const { run, saves } = setup();
    expect(await run([1])).toMatchObject({ made: 1, files: 1 });
    expect(saves[0]!.combined).toBeUndefined();
  });
  it("lists a wrong page and carries on; stops when DGPS stops answering, keeping what was made", async () => {
    const { run, bridge } = setup((n) => (n === 2 ? { ok: false, reason: "Not approved.", stop: false } : n === 4 ? { ok: false, reason: "DGPS didn't answer.", stop: true } : undefined));
    const result = (await run([1, 2, 3, 4, 5]))!;
    expect(result.madeIds).toEqual(["a1", "a3"]);
    expect(result.problems.map((p) => [p.name, p.reason])).toEqual([["NEW NAME 2", "Not approved."], ["NEW NAME 4", "DGPS didn't answer."], ["NEW NAME 5", "Not tried, as DGPS stopped answering."]]);
    expect(bridge.approvalPage).toHaveBeenCalledTimes(4);
  });
  it("cancelling the folder does nothing; nothing made saves nothing", async () => {
    const cancelled = setup(undefined, "");
    expect(await cancelled.run([1])).toBeUndefined();
    expect(cancelled.bridge.approvalPage).not.toHaveBeenCalled();
    const none = setup(() => ({ ok: false, reason: "x", stop: false }));
    expect(await none.run([1])).toMatchObject({ made: 0, files: 0 });
    expect(none.bridge.approvalSave).not.toHaveBeenCalled();
  });
  it("a PDF that couldn't be saved is a problem, not made", async () => {
    const { run, bridge } = setup();
    bridge.approvalSave.mockResolvedValueOnce({ savedIds: ["a1"], noCopyIds: [], combined: false });
    expect(await run([1, 2])).toMatchObject({ made: 1, madeIds: ["a1"], combinedFailed: true, problems: [{ name: "NEW NAME 2" }] });
  });
});
