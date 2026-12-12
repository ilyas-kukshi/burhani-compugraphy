import { describe, expect, it } from "vitest";
import type { Applicant, PortalAccountInput } from "@bc/contracts";
import { makeDetails } from "../applicant/testing.js";
import { batchNameFor } from "../dashboard/batches.js";
import { matchPlace, missingPlaceReason } from "./liveLists.js";
import { portalFieldValues } from "./fields.js";
import { portalAccountProblems } from "./portalAccount.js";
import { locationComplete, locationsNeeded } from "./ready.js";
import { resumeDecision } from "./resume.js";
import { submissionOutcome } from "./outcomes.js";
import { applySubmissionEvent, submissionEventProblem } from "./records.js";
import { editedApplicantRecord } from "../applicant/records.js";

const ilyas = { id: "u1", name: "Ilyas" };
const ctx = { by: ilyas, now: "2026-12-12T10:00:00.000Z" };
const thane = { id: "517", name: "Thane" };
const airoli = { id: "5501", name: "Airoli" };

const fullLocation = { district: thane, taluka: { id: "4201", name: "Thane" }, village: airoli };

function applicant(over: Partial<Applicant> = {}): Applicant {
  return {
    id: "a1",
    oldName: { first: "RAVI", last: "SHARMA" },
    newName: { first: "RAVI", last: "VERMA" },
    source: "handwritten_form",
    stage: "ready_to_submit",
    details: makeDetails({ source: "handwritten_form", location: fullLocation }),
    version: 3,
    createdAt: "2026-12-10T10:00:00.000Z",
    createdBy: ilyas,
    updatedAt: "2026-12-10T10:00:00.000Z",
    updatedBy: ilyas,
    ...over,
  };
}

function apply(a: Applicant, ...events: Parameters<typeof applySubmissionEvent>[1][]) {
  let current = a;
  for (const e of events) {
    const r = applySubmissionEvent(current, e, ctx);
    if (!r.ok) throw new Error(`${e.type}: ${r.message}`);
    current = r.applicant;
  }
  return current;
}

describe("live list matching (AC 1)", () => {
  const live = [{ id: "5500", name: "Ghansoli" }, { id: "5501", name: "Airoli " }];

  it("matches exact names and ids", () => {
    expect(matchPlace(airoli, [{ id: "5501", name: "Airoli" }])).toEqual({ kind: "match", option: { id: "5501", name: "Airoli" } });
  });

  it("matches differences only in letter case or spacing", () => {
    expect(matchPlace({ id: "5501", name: "AIROLI" }, live)).toMatchObject({ kind: "match", option: { id: "5501" } });
    expect(matchPlace({ id: "9", name: "navi  mumbai" }, [{ id: "77", name: "Navi Mumbai" }])).toMatchObject({ kind: "match", option: { id: "77" } });
  });

  it("never guesses anything else, and offers the current options", () => {
    expect(matchPlace({ id: "5501", name: "Airoli Sector 5" }, live)).toEqual({ kind: "missing", options: live });
    expect(matchPlace({ id: "1", name: "Airolli" }, live).kind).toBe("missing");
  });

  it("explains a missing value in plain words", () => {
    expect(missingPlaceReason("village", { id: "1", name: "Airoli" }, thane)).toBe("Village 'Airoli' is no longer in the portal's list for Thane.");
    expect(missingPlaceReason("district", { id: "1", name: "Thane" })).toBe("District 'Thane' is no longer in the portal's list.");
  });
});

describe("batch names (AC 2)", () => {
  it("names by the day in India, then numbers later batches", () => {
    expect(batchNameFor(12, 11, [])).toBe("Batch 12 Dec");
    expect(batchNameFor(12, 11, ["Batch 12 Dec"])).toBe("Batch 12 Dec (2)");
    expect(batchNameFor(12, 11, ["Batch 12 Dec", "Batch 12 Dec (2)"])).toBe("Batch 12 Dec (3)");
  });
});

describe("resuming an applicant (AC 3)", () => {
  it("starts again when nothing was created", () => {
    expect(resumeDecision(applicant())).toBe("start");
    expect(resumeDecision(applicant({ submission: { batchId: "b1", startedAt: ctx.now, startedBy: ilyas } }))).toBe("start");
  });

  it("continues by ID once one is saved", () => {
    expect(resumeDecision(applicant({ portal: { applicationId: "123", districtId: "517", serviceId: "2239", createdAt: ctx.now, createdBy: ilyas } }))).toBe("continue");
  });

  it("asks, and never creates again, when the creating click happened without an ID", () => {
    expect(resumeDecision(applicant({ submission: { batchId: "b1", startedAt: ctx.now, startedBy: ilyas, creatingAt: ctx.now } }))).toBe("ask");
  });
});

describe("portal field values (AC 6)", () => {
  const account: PortalAccountInput = { username: "burhani", salutation: "MR", dateOfBirth: "25/05/1967", gender: "M", email: "a@b.com" };

  it("takes the account holder's details from Settings and the applicant's from their details", () => {
    const details = makeDetails({ oldName: { first: "ANITA", middle: "SURESH", last: "PATIL" }, newName: { first: "ANITA", last: "SHAH" } });
    const v = portalFieldValues(details, account);
    expect(v.salutation).toBe("MR");
    expect(v.gender).toBe("M");
    expect(v.dateOfBirth).toBe("25/05/1967");
    expect(v.text).toEqual({
      EmailID: "a@b.com",
      Address: details.address,
      PinCode: details.pincode,
      FrmFirstName: "ANITA",
      FrmMiddleName: "SURESH",
      FrmLastName: "PATIL",
      ToFrtName: "ANITA",
      ToMiddleName: "",
      ToLastName: "SHAH",
      Reasion: details.reason,
    });
  });

  it("never touches the account's name or mobile", () => {
    const v = portalFieldValues(makeDetails({ formMobile: "9999999999" }), account);
    expect(Object.keys(v.text)).not.toContain("Mobile");
    expect(Object.keys(v.text)).not.toContain("FullName");
  });
});

describe("portal account settings", () => {
  const good: PortalAccountInput = { username: "burhani", salutation: "MR", dateOfBirth: "25/05/1967", gender: "M", email: "juzar@gmail.com" };
  const now = new Date("2026-12-12T00:00:00Z");

  it("accepts complete details", () => {
    expect(portalAccountProblems(good, now)).toEqual({});
  });

  it("explains each problem", () => {
    const p = portalAccountProblems({ ...good, username: " ", dateOfBirth: "31/02/1990", email: "x@y", gender: "X" as never }, now);
    expect(Object.keys(p).sort()).toEqual(["dateOfBirth", "email", "gender", "username"]);
    expect(portalAccountProblems({ ...good, dateOfBirth: "01/01/2015" }, now).dateOfBirth).toMatch(/18/);
  });
});

describe("locations needed before submitting (AC 6)", () => {
  it("needs all three", () => {
    expect(locationComplete(fullLocation)).toBe(true);
    expect(locationComplete({ district: thane })).toBe(false);
    const a = applicant();
    const b = applicant({ id: "a2", details: makeDetails({ location: { district: thane } }) });
    expect(locationsNeeded([a, b]).map((x) => x.id)).toEqual(["a2"]);
  });
});

describe("what goes wrong, and what the operator sees (AC 8)", () => {
  it("maps each problem to a stage reason and action", () => {
    expect(submissionOutcome({ kind: "location", level: "village", saved: airoli, parent: thane })).toEqual({
      reason: "Village 'Airoli' is no longer in the portal's list for Thane.",
      action: "choose_village",
    });
    expect(submissionOutcome({ kind: "portal_rejected", message: "Enter valid Email ID" })).toEqual({ reason: "The portal didn't accept the form: Enter valid Email ID", action: "edit_details" });
    expect(submissionOutcome({ kind: "stopped_before_create", detail: "form didn't load" })).toEqual({ reason: "Portal filling stopped: form didn't load", action: "retry_automation" });
    expect(submissionOutcome({ kind: "after_create", applicationId: "1234567", detail: "documents weren't uploaded" })).toEqual({
      reason: "Created as 1234567, but documents weren't uploaded",
      action: "retry_automation",
    });
    expect(submissionOutcome({ kind: "created_unknown" })).toEqual({ reason: "May have been created on the portal; check before retrying.", action: "check_portal" });
  });
});

describe("submission records (AC 8, 13)", () => {
  it("runs through a submission: started, creating, created, submitted", () => {
    const a = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" }, { type: "created", applicationId: "1234567", districtId: "517" }, { type: "submitted" });
    expect(a.stage).toBe("submitted");
    expect(a.batchId).toBe("b1");
    expect(a.applicationId).toBe("1234567");
    expect(a.portal).toMatchObject({ applicationId: "1234567", districtId: "517", serviceId: "2239", createdBy: ilyas, submittedBy: ilyas });
    expect(a.submission).toBeUndefined();
    expect(a.version).toBe(3);
  });

  it("only starts applicants that are ready (or being retried)", () => {
    expect(applySubmissionEvent(applicant({ stage: "preparing" }), { type: "started", batchId: "b1" }, ctx).ok).toBe(false);
    const failed = apply(applicant(), { type: "started", batchId: "b1" }, { type: "failed", reason: "Portal filling stopped: x", action: "retry_automation" });
    expect(failed).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation", fromStage: "ready_to_submit" }, batchId: "b1" });
    const retried = apply(failed, { type: "started", batchId: "b1" });
    expect(retried.stage).toBe("ready_to_submit");
    expect(retried.needsFix).toBeUndefined();
  });

  it("never accepts a second, different application ID", () => {
    const a = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" }, { type: "created", applicationId: "111", districtId: "517" });
    const again = applySubmissionEvent(a, { type: "created", applicationId: "222", districtId: "517" }, ctx);
    expect(again).toMatchObject({ ok: false, code: "conflict" });
    expect(applySubmissionEvent(a, { type: "created", applicationId: "111", districtId: "517" }, ctx).ok).toBe(true);
  });

  it("refuses a retry while the portal may already have created it", () => {
    const unsure = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" }, { type: "failed", reason: "x", action: "check_portal" });
    expect(applySubmissionEvent(unsure, { type: "started", batchId: "b1" }, ctx)).toMatchObject({ ok: false });
    const cleared = apply(unsure, { type: "not_created" });
    expect(cleared.stage).toBe("ready_to_submit");
    expect(apply(cleared, { type: "started", batchId: "b1" }).stage).toBe("ready_to_submit");
  });

  it("accepts an ID typed in after checking the portal, then continues by it", () => {
    const unsure = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" }, { type: "failed", reason: "x", action: "check_portal" });
    const known = apply(unsure, { type: "created", applicationId: "7654321", districtId: "517", byHand: true });
    expect(known).toMatchObject({ stage: "ready_to_submit", applicationId: "7654321", portal: { enteredByHand: true } });
    expect(resumeDecision(known)).toBe("continue");
  });

  it("stopping before anything was created takes it out of the batch", () => {
    const a = apply(applicant(), { type: "started", batchId: "b1" }, { type: "stopped" });
    expect(a).toMatchObject({ stage: "ready_to_submit" });
    expect(a.batchId).toBeUndefined();
    expect(a.submission).toBeUndefined();
  });

  it("can't stop once the creating click happened", () => {
    const a = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" });
    expect(applySubmissionEvent(a, { type: "stopped" }, ctx).ok).toBe(false);
  });

  it("sends an applicant whose location disappeared to Needs fix, from wherever it was", () => {
    const a = apply(applicant({ stage: "preparing" }), { type: "location_missing", reason: "Village 'Airoli' is no longer in the portal's list for Thane." });
    expect(a).toMatchObject({ stage: "needs_fix", needsFix: { action: "choose_village", fromStage: "preparing" } });
    expect(applySubmissionEvent(applicant({ stage: "submitted" }), { type: "location_missing", reason: "x" }, ctx).ok).toBe(false);
  });

  it("checks the ID is digits", () => {
    const a = apply(applicant(), { type: "started", batchId: "b1" }, { type: "creating" });
    expect(applySubmissionEvent(a, { type: "created", applicationId: "12a", districtId: "517" }, ctx)).toMatchObject({ ok: false, code: "invalid" });
  });
});

describe("choosing a location again", () => {
  it("returns an applicant to where it was once all three are chosen", () => {
    const gone = apply(applicant(), { type: "location_missing", reason: "Village 'Airoli' is no longer in the portal's list for Thane." });
    const partial = editedApplicantRecord(gone, makeDetails({ source: "handwritten_form", location: { district: thane } }), ctx);
    expect(partial.ok && partial.applicant.stage).toBe("needs_fix");
    const fixed = editedApplicantRecord(gone, makeDetails({ source: "handwritten_form", location: { ...fullLocation, village: { id: "5500", name: "Ghansoli" } } }), ctx);
    expect(fixed.ok && fixed.applicant.stage).toBe("ready_to_submit");
  });
});

describe("events over the wire", () => {
  it("accepts well-formed events and rejects anything else", () => {
    expect(submissionEventProblem({ type: "created", applicationId: "1", districtId: "2" })).toBeUndefined();
    expect(submissionEventProblem({ type: "failed", reason: "x", action: "retry_automation" })).toBeUndefined();
    expect(submissionEventProblem({ type: "failed", reason: "x", action: "explode" })).toMatch(/action/);
    expect(submissionEventProblem({ type: "created", applicationId: "1", districtId: "2", path: "/Users" })).toMatch(/Unexpected/);
    expect(submissionEventProblem({ type: "nope" })).toMatch(/Unknown/);
  });
});
