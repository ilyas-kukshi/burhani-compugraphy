import { describe, expect, it } from "vitest";
import { dgpsLine, dgpsRunResult, gazetteOverdue, lastCheckLine, publishedLine, whenChecked } from "./dgpsText";

// Spec 0012. 01:42 UTC is 7:12 am in India.
const now = new Date("2026-12-17T06:00:00.000Z");
const run = { at: "2026-12-17T01:42:00.000Z", trigger: "automatic" as const, ok: true, approved: 0, rejected: 0, pending: 0, unreadable: 0, remaining: 0 };

describe("DGPS words", () => {
  it("says when, in India's time", () => {
    expect(whenChecked("2026-12-17T01:42:00.000Z", now)).toBe("today, 7:12 am");
    expect(whenChecked("2026-12-15T01:42:00.000Z", now)).toBe("15 Dec, 7:12 am");
  });
  it("puts the registration number or the wait under the stage", () => {
    expect(dgpsLine({ stage: "approved", dgps: { outcome: "approved", registrationNumber: "M-26516837", checkedAt: run.at } }, now)).toBe("M-26516837");
    expect(dgpsLine({ stage: "paid", dgps: { outcome: "pending", checkedAt: run.at } }, now)).toBe("Not decided yet, checked today, 7:12 am");
    expect(dgpsLine({ stage: "paid", dgps: { outcome: "unreadable", checkedAt: run.at } }, now)).toBe("Couldn't read DGPS's answer, checked today, 7:12 am");
    expect(dgpsLine({ stage: "needs_fix", dgps: { outcome: "rejected", message: "x", checkedAt: run.at } }, now)).toBeUndefined();
    expect(dgpsLine({ stage: "paid" }, now)).toBeUndefined();
  });
  it("sums up a check", () => {
    expect(dgpsRunResult({ ...run, approved: 3, rejected: 1, pending: 2 })).toBe("3 approved, 1 rejected, 2 still waiting.");
    expect(dgpsRunResult(run)).toBe("Nothing to check: no Paid or Approved applicants.");
    expect(dgpsRunResult({ ...run, approved: 3, published: 2, pending: 1 })).toBe("2 now in the gazette, 1 approved, 1 still waiting.");
    expect(dgpsRunResult({ ...run, ok: false, approved: 1, remaining: 2 })).toBe("Couldn't reach DGPS. Try again later. Before that: 1 approved.");
    expect(dgpsRunResult({ ...run, ok: false, remaining: 2, problem: "DGPS didn't answer (timed out)." })).toBe("DGPS didn't answer (timed out). Try again later.");
  });
  it("says when DGPS was last checked", () => {
    expect(lastCheckLine(null)).toBe("DGPS hasn't been checked yet. The desktop app checks once a day.");
    expect(lastCheckLine(run, now)).toBe("DGPS status checked today, 7:12 am.");
    expect(lastCheckLine({ ...run, ok: false }, now)).toBe("DGPS didn't answer, today, 7:12 am.");
  });
});

describe("gazette words (spec 0013)", () => {
  it("says where it was published", () => {
    expect(publishedLine({ batch: "3389", seenAt: "2026-12-24T01:42:00.000Z" })).toBe("In the gazette: batch 3389, seen 24 Dec");
  });
  it("flags Approved applicants four weeks after approval", () => {
    const at = (iso: string) => ({ stage: "approved" as const, dgps: { outcome: "approved" as const, checkedAt: iso, decidedAt: iso } });
    expect(gazetteOverdue(at("2026-11-19T06:00:00.000Z"), now)).toBe(true);
    expect(gazetteOverdue(at("2026-11-20T06:00:00.000Z"), now)).toBe(false);
    expect(gazetteOverdue({ stage: "approved" }, now)).toBe(false);
  });
});
