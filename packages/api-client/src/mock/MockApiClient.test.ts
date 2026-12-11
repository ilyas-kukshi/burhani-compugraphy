import { describe, expect, it } from "vitest";
import { PIPELINE_STAGES, SOURCES, FIX_ACTIONS } from "@bc/contracts";
import { MockApiClient } from "./MockApiClient.js";

describe("MockApiClient sample data", () => {
  it("covers every stage, including needs fix, so the dashboard is always demoable", async () => {
    const stages = new Set((await new MockApiClient().listApplicants()).map((a) => a.stage));
    for (const s of [...PIPELINE_STAGES, "needs_fix"]) expect(stages).toContain(s);
  });

  it("covers every source", async () => {
    const sources = new Set((await new MockApiClient().listApplicants()).map((a) => a.source));
    for (const s of SOURCES) expect(sources).toContain(s);
  });

  it("covers every fix action", async () => {
    const actions = new Set((await new MockApiClient().listApplicants()).map((a) => a.needsFix?.action).filter(Boolean));
    for (const a of FIX_ACTIONS) expect(actions).toContain(a);
  });

  it("keeps the data consistent with the contract", async () => {
    const client = new MockApiClient();
    const batchIds = new Set((await client.listBatches()).map((b) => b.id));
    for (const a of await client.listApplicants()) {
      expect(a.stage === "needs_fix").toBe(Boolean(a.needsFix));
      const submittedOrLater = ["submitted", "paid"].includes(a.stage);
      if (submittedOrLater) expect(a.applicationId).toMatch(/^\d{22}$/);
      if (submittedOrLater) expect(a.batchId).toBeDefined();
      if (a.batchId) expect(batchIds).toContain(a.batchId);
    }
  });

  it("gives every Preparing applicant a checklist that matches its source", async () => {
    const preparing = (await new MockApiClient().listApplicants()).filter((a) => a.stage === "preparing");
    expect(preparing.length).toBeGreaterThan(0);
    for (const a of preparing) {
      expect(a.checklist).toBeDefined();
      // The form item exists only for forms generated here.
      expect(a.checklist!.formGenerated !== undefined).toBe(a.source === "generated_form");
    }
  });

  it("lists batches newest first", async () => {
    const batches = await new MockApiClient().listBatches();
    const sorted = [...batches].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    expect(batches).toEqual(sorted);
  });
});

describe("MockApiClient behaviour", () => {
  it("can start empty, to show the empty state", async () => {
    expect(await new MockApiClient({ scenario: "empty" }).listApplicants()).toEqual([]);
  });

  it("can simulate an unreachable server", async () => {
    await expect(new MockApiClient({ scenario: "unreachable" }).listApplicants()).rejects.toThrow();
  });

  it("does not let callers mutate its stored data", async () => {
    const client = new MockApiClient();
    const [first] = await client.listApplicants();
    first!.stage = "paid";
    expect((await client.listApplicants())[0]!.stage).not.toBe("paid");
  });
});
