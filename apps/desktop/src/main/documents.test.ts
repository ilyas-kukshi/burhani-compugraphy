import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import type { ApiClient } from "@bc/api-client";
import type { DocumentReport } from "@bc/contracts";
import { FolderKeeper } from "./documents.js";
import { LinkStore } from "./links.js";

const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), "bc-keeper-"));
  dirs.push(d);
  return d;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const details = { source: "handwritten_form", oldName: { first: "A", last: "B" }, newName: { first: "A", last: "C" }, reason: "", address: "", pincode: "", formMobile: "", minor: false, location: {} };

async function keeperFor(reportDocuments: (id: string, r: DocumentReport) => Promise<unknown>) {
  const folder = temp();
  const links = new LinkStore(join(temp(), "links.json"));
  await links.set("a1", folder);
  const api = { getApplicant: async () => ({ id: "a1", details }), reportDocuments } as unknown as ApiClient;
  return { folder, keeper: new FolderKeeper(links, () => api, temp(), () => undefined) };
}
const photo = () => sharp({ create: { width: 300, height: 400, channels: 3, background: "#c9b8a6" } }).jpeg().toBuffer();

// Spec 0021
describe("keeping linked folders checked", () => {
  it("reads again when a file changes during a read, so the change isn't missed (AC 2)", async () => {
    const reports: DocumentReport[] = [];
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    let started = () => {};
    const reporting = new Promise<void>((r) => (started = r));
    const { folder, keeper } = await keeperFor(async (_id, r) => {
      reports.push(r);
      started();
      if (reports.length === 1) await held;
    });
    const first = keeper.refresh("a1");
    await reporting;
    writeFileSync(join(folder, "photo.jpg"), await photo());
    const second = keeper.refresh("a1");
    release();
    await first;
    expect((await second)?.slots.map((s) => s.slot)).toEqual(["photo"]);
    expect(reports[0]!.slots).toEqual([]);
    expect(reports.at(-1)!.slots).toEqual(["photo"]);
    keeper.stop();
  });
  it("lists the linked folders, with a time only once the server had the result", async () => {
    let fail = true;
    const { folder, keeper } = await keeperFor(async () => {
      if (fail) throw new Error("offline");
    });
    await keeper.refresh("a1");
    expect(await keeper.linked()).toEqual([{ applicantId: "a1", folder }]);
    fail = false;
    const view = await keeper.refresh("a1");
    expect(await keeper.linked()).toEqual([{ applicantId: "a1", folder, checkedAt: view!.readAt }]);
    keeper.stop();
  });
});
