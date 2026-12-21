import { describe, expect, it } from "vitest";
import { isSelectable, pruneSelection, selectAllShown, selectionKind, toggleSelected } from "./selection.js";
import { makeApplicant } from "./testing.js";

const ready1 = makeApplicant({ id: "r1", stage: "ready_to_submit" });
const ready2 = makeApplicant({ id: "r2", stage: "ready_to_submit" });
// Paid rows are never selectable (Submitted ones are since spec 0016; see below).
const submitted = makeApplicant({ id: "s1", stage: "paid" });
const sorted = (s: ReadonlySet<string>) => [...s].sort();

// AC 6: only Ready to submit applicants can be selected; select all = shown Ready to submit;
// selections no longer shown or no longer ready are dropped.
describe("selection for Submit to portal", () => {
  it("only Ready to submit applicants are selectable", () => {
    expect(isSelectable(ready1)).toBe(true);
    expect(isSelectable(submitted)).toBe(false);
    expect(isSelectable(makeApplicant({ stage: "needs_fix", needsFix: { reason: "x", action: "retry_automation", fromStage: "ready_to_submit" } }))).toBe(false);
  });

  it("toggles a selectable applicant on and off", () => {
    const on = toggleSelected(new Set(), ready1);
    expect(sorted(on)).toEqual(["r1"]);
    expect(sorted(toggleSelected(on, ready1))).toEqual([]);
  });

  it("ignores toggling an applicant that isn't selectable", () => {
    expect(sorted(toggleSelected(new Set(), submitted))).toEqual([]);
  });

  it("select all picks exactly the shown Ready to submit applicants", () => {
    expect(sorted(selectAllShown([ready1, submitted, ready2]))).toEqual(["r1", "r2"]);
  });

  it("drops selections that are no longer shown", () => {
    expect(sorted(pruneSelection(new Set(["r1", "r2"]), [ready2, submitted]))).toEqual(["r2"]);
  });

  it("drops selections that are no longer ready", () => {
    const moved = { ...ready1, stage: "paid" as const };
    expect(sorted(pruneSelection(new Set(["r1"]), [moved]))).toEqual([]);
  });

  it("returns the same set when nothing changes, so callers can skip re-rendering", () => {
    const selected = new Set(["r1"]);
    expect(pruneSelection(selected, [ready1])).toBe(selected);
  });
});

// Spec 0013: Published rows are selected for Gazette pages, one kind at a time.
describe("selecting Published applicants", () => {
  const row = (id: string, stage: "ready_to_submit" | "published" | "paid") => ({ id, stage }) as unknown as import("@bc/contracts").ApplicantSummary;
  const shown = [row("r1", "ready_to_submit"), row("p1", "published"), row("p2", "published"), row("x", "paid")];
  it("selects Published rows, and a row of the other kind starts afresh", async () => {
    const { toggleSelected, selectionKind, selectAllShown } = await import("./selection.js");
    let s = toggleSelected(new Set(), shown[1]!, shown);
    s = toggleSelected(s, shown[2]!, shown);
    expect([...s]).toEqual(["p1", "p2"]);
    expect(selectionKind(s, shown)).toBe("published");
    s = toggleSelected(s, shown[0]!, shown);
    expect([...s]).toEqual(["r1"]);
    expect([...toggleSelected(s, shown[3]!, shown)]).toEqual(["r1"]);
    expect([...selectAllShown(shown.slice(1))]).toEqual(["p1", "p2"]);
  });
});

// Spec 0016: Submitted rows are selected for Pay.
describe("selecting Submitted applicants to pay", () => {
  const onPortal = makeApplicant({ id: "s1", stage: "submitted", applicationId: "2651990042239600379050" });
  const noId = makeApplicant({ id: "s2", stage: "submitted" });
  it("selects Submitted rows that are on the portal, one kind at a time", () => {
    expect(isSelectable(onPortal)).toBe(true);
    expect(isSelectable({ ...noId, applicationId: undefined } as typeof noId)).toBe(false);
    const shown = [ready1, onPortal];
    const s = toggleSelected(new Set(["r1"]), onPortal, shown);
    expect(sorted(s)).toEqual(["s1"]);
    expect(selectionKind(s, shown)).toBe("submitted");
  });

  it("select all takes Ready to submit first, then Submitted, then Published", () => {
    const published = makeApplicant({ id: "p1", stage: "published" });
    expect(sorted(selectAllShown([onPortal, published]))).toEqual(["s1"]);
    expect(sorted(selectAllShown([onPortal, ready1]))).toEqual(["r1"]);
  });
});
