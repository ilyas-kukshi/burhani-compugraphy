import { describe, expect, it, vi } from "vitest";
import { MockApiClient, MockBackend } from "@bc/api-client";
import type { Applicant } from "@bc/contracts";
import type { DgpsAnswer } from "@bc/core";
import { DgpsChecker } from "./dgps.js";
import { DgpsUnreachable } from "./dgpsClient.js";

// Spec 0012.
async function world(answers: Record<string, DgpsAnswer | "down">) {
  const backend = new MockBackend({ data: "empty", ownerEmail: "owner@example.com", now: () => "2026-12-17T01:35:00.000Z" });
  const api = new MockApiClient({ backend, signedInAs: null, delayMs: 0 });
  await api.signInWithGoogle("owner@example.com|Ilyas");
  for (const [i, appId] of Object.keys(answers).entries()) {
    backend.applicants.push({
      id: `p${i}`,
      oldName: { first: "SANA", last: "SHAIKH" },
      newName: { first: "SANA", last: "KHAN" },
      source: "generated_form",
      stage: "paid",
      applicationId: appId,
      portal: { applicationId: appId, districtId: "519", serviceId: "2239", createdAt: "2026-12-12T10:00:00.000Z", createdBy: { id: "u", name: "Ilyas" } },
      payment: { paidOn: "12/12/2026", recordedAt: "2026-12-12T11:00:00.000Z", recordedBy: { id: "u", name: "Ilyas" } },
      updatedAt: "2026-12-12T11:00:00.000Z",
      createdAt: "2026-12-10T10:00:00.000Z",
      createdBy: { id: "u", name: "Ilyas" },
      updatedBy: { id: "u", name: "Ilyas" },
      version: 3,
      details: {} as Applicant["details"],
    } as Applicant);
  }
  const ask = vi.fn(async (id: string) => {
    const a = answers[id]!;
    if (a === "down") throw new DgpsUnreachable("DGPS didn't answer.");
    return a;
  });
  const changed = vi.fn();
  const checker = new DgpsChecker({ api: () => api, ask, changed, now: () => new Date("2026-12-17T01:35:00.000Z"), pause: async () => {} });
  return { api, backend, ask, changed, checker };
}

describe("the DGPS check from the desktop app", () => {
  it("asks about each Paid applicant and reports the answers", async () => {
    const { api, checker, changed } = await world({
      "2651990000000000900001": { outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." },
      "2651990000000000900002": { outcome: "rejected", message: "Rejected: photo unclear" },
      "2651990000000000900003": { outcome: "pending", message: "Your application is in process" },
    });
    const run = await checker.check();
    expect(run).toMatchObject({ trigger: "button", ok: true, approved: 1, rejected: 1, pending: 1, unreadable: 0, remaining: 0 });
    expect((await api.listApplicants()).map((a) => a.stage).sort()).toEqual(["approved", "needs_fix", "paid"]);
    expect(changed).toHaveBeenCalledTimes(3);
    expect(await api.lastDgpsCheck()).toEqual(run);
  });

  it("watches Approved applicants until they're printed in the gazette", async () => {
    const { api, backend, checker } = await world({
      "2651990000000000900001": { outcome: "approved", registrationNumber: "M-26489296", message: "Your application approved by DGPS.", gazetteBatch: "3389" },
    });
    backend.applicants[0] = { ...backend.applicants[0]!, stage: "approved", dgps: { outcome: "approved", registrationNumber: "M-26489296", checkedAt: "2026-12-16T01:35:00.000Z", decidedAt: "2026-12-14T01:35:00.000Z" } };
    expect(await checker.check()).toMatchObject({ approved: 1, published: 1, pending: 0 });
    expect((await api.listApplicants())[0]).toMatchObject({ stage: "published", gazette: { batch: "3389" } });
  });

  it("counts an Approved applicant not yet in the gazette as still waiting", async () => {
    const { backend, checker } = await world({ "2651990000000000900001": { outcome: "approved", registrationNumber: "M-26489296", message: "Your application approved by DGPS." } });
    backend.applicants[0] = { ...backend.applicants[0]!, stage: "approved", dgps: { outcome: "approved", registrationNumber: "M-26489296", checkedAt: "2026-12-16T01:35:00.000Z", decidedAt: "2026-12-14T01:35:00.000Z" } };
    expect(await checker.check()).toMatchObject({ approved: 0, pending: 1, published: 0 });
  });

  it("stops when DGPS stops answering, and says so", async () => {
    const { checker, ask } = await world({
      "2651990000000000900001": { outcome: "approved", registrationNumber: "M-1234567", message: "Your application approved by DGPS." },
      "2651990000000000900002": "down",
      "2651990000000000900003": { outcome: "pending" },
    });
    expect(await checker.check()).toMatchObject({ ok: false, problem: "DGPS didn't answer.", approved: 1, remaining: 2 });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("runs by itself once a day, and only when someone is due", async () => {
    const { checker, ask } = await world({ "2651990000000000900003": { outcome: "pending" } });
    await checker.checkIfDue();
    await checker.checkIfDue(); // same day: not again
    expect(ask).toHaveBeenCalledTimes(1);
    const none = await world({});
    await none.checker.checkIfDue();
    expect(await none.api.lastDgpsCheck()).toBeNull();
  });
});
