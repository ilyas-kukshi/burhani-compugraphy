import { mkdir, mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { approvalPageProblem, type PageSeen } from "./approvalCheck.js";

vi.mock("electron", () => ({ BrowserWindow: class {} }));
const { saveApprovalPages } = await import("./approvals.js");

// Spec 0027. Made-up numbers.
const ID = "2651990000000000900001";
const REG = "M-26500001";
const page = (reg: string, message: string) =>
  `<input name="txtApplicant" type="text" id="txtApplicant" /><span id="grdShowDetails_Name_lblRegistrationNo_0">${reg}</span><span id="lblStatusMessage">${message}</span>`;
const good: PageSeen = { html: page(REG, "Your application approved by DGPS."), applicationId: ID, service: "2239", picturesMissing: 0 };

describe("checking DGPS's page before keeping it", () => {
  it("keeps only the right application, approved, with its pictures", () => {
    expect(approvalPageProblem(good, ID, REG)).toBeUndefined();
    const reason = (over: Partial<PageSeen>) => approvalPageProblem({ ...good, ...over }, ID, REG);
    expect(reason({ applicationId: "2651990000000000900002" })).toEqual({ reason: "DGPS's page shows another application.", stop: false });
    expect(reason({ html: page("M-26500009", "Your application approved by DGPS.") })).toEqual({ reason: "DGPS's page shows M-26500009, not M-26500001.", stop: false });
    expect(reason({ html: page("", "Your application is in process") })).toEqual({ reason: `DGPS's page doesn't say approved: "Your application is in process".`, stop: false });
    expect(reason({ html: `<input id="txtApplicant" />` })).toMatchObject({ stop: false });
    expect(reason({ picturesMissing: 1 })).toEqual({ reason: "DGPS's page didn't load fully. Try again.", stop: false });
    expect(reason({ html: "<html>Service Unavailable</html>" })).toMatchObject({ stop: true });
  });
});

describe("saving", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const file = (n: number, text = `page ${n}`) => ({ applicantId: `a${n}`, applicationId: `265199000000000090000${n}`, name: `Gazz-${n} - NEW NAME - M-2650000${n}`, bytes: bytes(text) });

  it("saves one per applicant, a copy in linked folders, and never replaces a combined file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "approval-"));
    const own = join(dir, "customer");
    await mkdir(own);
    const out = join(dir, "out");
    const folderOf = async (id: string) => (id === "a1" ? own : id === "a2" ? join(dir, "gone") : undefined);
    const all = { name: "Approval pages 1 Jan 2027 - 3 applicants", bytes: bytes("all") };
    expect(await saveApprovalPages(out, [file(1), file(2), file(3)], all, folderOf)).toEqual({ savedIds: ["a1", "a2", "a3"], noCopyIds: ["a2", "a3"], combined: true });
    expect(await readdir(own)).toEqual(["approval-2651990000000000900001.pdf"]);
    await saveApprovalPages(out, [file(1, "again")], { ...all, bytes: bytes("later") }, folderOf);
    expect((await readdir(out)).sort()).toEqual([
      "Approval pages 1 Jan 2027 - 3 applicants 2.pdf",
      "Approval pages 1 Jan 2027 - 3 applicants.pdf",
      "Gazz-1 - NEW NAME - M-26500001.pdf",
      "Gazz-2 - NEW NAME - M-26500002.pdf",
      "Gazz-3 - NEW NAME - M-26500003.pdf",
    ]);
    expect(await readFile(join(out, "Approval pages 1 Jan 2027 - 3 applicants.pdf"), "utf8")).toBe("all");
    expect(await readFile(join(out, "Gazz-1 - NEW NAME - M-26500001.pdf"), "utf8")).toBe("again");
    expect(await readFile(join(own, "approval-2651990000000000900001.pdf"), "utf8")).toBe("again");
  });

  it("one file that can't be written doesn't stop the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const dir = await mkdtemp(join(tmpdir(), "approval-"));
    await mkdir(join(dir, "Gazz-1 - NEW NAME - M-26500001.pdf")); // stands in for a file that is locked
    expect(await saveApprovalPages(dir, [file(1), file(2)], undefined, async () => undefined)).toEqual({ savedIds: ["a2"], noCopyIds: ["a2"], combined: false });
  });
});
