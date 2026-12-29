import { GAZETTE_NAME_CHANGE_SERVICE_ID, SUBMISSION_FIX_ACTIONS, type Applicant, type SubmissionEvent } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";

/**
 * How each submission event changes an applicant (spec 0005). Pure, so the backend and the sample
 * client apply the same rules. Like document reports, these don't bump `version`.
 */
export type SubmissionResult =
  | { ok: true; applicant: Applicant }
  | { ok: false; code: "invalid" | "conflict"; message: string };

const fail = (message: string, code: "invalid" | "conflict" = "invalid"): SubmissionResult => ({ ok: false, code, message });

const RETRYABLE = new Set(["retry_automation", "choose_village", "edit_details", "review"]);

function withoutFix(a: Applicant): Applicant {
  const { needsFix: _n, ...rest } = a;
  return rest;
}

export function applySubmissionEvent(current: Applicant, event: SubmissionEvent, { by, now }: ChangeContext): SubmissionResult {
  const touched = (a: Applicant): SubmissionResult => ({ ok: true, applicant: { ...a, updatedAt: now } });

  switch (event.type) {
    case "started": {
      if (current.archived) return fail("It's archived; an Owner can restore it.");
      if (!event.batchId) return fail("Name the batch.");
      if (current.submission?.creatingAt && !current.portal) return fail("The portal may already have created this application. Check the portal first.");
      const retrying = current.stage === "needs_fix" && current.needsFix && RETRYABLE.has(current.needsFix.action) && current.needsFix.fromStage === "ready_to_submit";
      if (current.stage !== "ready_to_submit" && !retrying) return fail("Only applicants that are ready to submit can be submitted.");
      const batchId = current.batchId ?? event.batchId;
      return touched({
        ...withoutFix(current),
        stage: "ready_to_submit",
        batchId,
        submission: { batchId, startedAt: now, startedBy: by },
      });
    }
    case "creating": {
      if (!current.submission) return fail("This applicant isn't being submitted.");
      return touched({ ...current, submission: { ...current.submission, creatingAt: now } });
    }
    case "created": {
      if (!/^\d{1,30}$/.test(event.applicationId ?? "")) return fail("The application ID should be digits.");
      if (!/^\d{1,10}$/.test(event.districtId ?? "")) return fail("The district id should be digits.");
      if (current.portal) {
        return current.portal.applicationId === event.applicationId
          ? { ok: true, applicant: current }
          : fail(`This applicant is already saved as application ${current.portal.applicationId}.`, "conflict");
      }
      const unsure = current.stage === "needs_fix" && current.needsFix?.action === "check_portal";
      if (!current.submission && !unsure) return fail("This applicant isn't being submitted.");
      const portal = {
        applicationId: event.applicationId,
        districtId: event.districtId,
        serviceId: GAZETTE_NAME_CHANGE_SERVICE_ID,
        createdAt: now,
        createdBy: by,
        ...(event.byHand ? { enteredByHand: true } : {}),
      };
      const base = unsure ? { ...withoutFix(current), stage: "ready_to_submit" as const } : current;
      return touched({ ...base, applicationId: event.applicationId, portal });
    }
    case "submitted": {
      if (!current.portal) return fail("No application ID is saved for this applicant.");
      if (event.districtId !== undefined && !/^\d{1,10}$/.test(event.districtId)) return fail("The district id should be digits.");
      const { submission: _s, portalUpdate: _u, checklist: _c, ...rest } = withoutFix(current);
      const contents = current.documents?.report?.contents;
      return touched({ ...rest, ...(contents ? { filedDocuments: contents } : {}), stage: "submitted", portal: { ...current.portal, ...(event.districtId ? { districtId: event.districtId } : {}), submittedAt: now, submittedBy: by } });
    }
    case "failed": {
      if (!event.reason?.trim()) return fail("Give the reason.");
      if (event.action === "check_portal" && (current.portal || !current.submission?.creatingAt)) return fail("Only an application that may have been created needs checking.");
      return touched({ ...current, stage: "needs_fix", needsFix: { reason: event.reason, action: event.action, fromStage: "ready_to_submit" } });
    }
    case "stopped": {
      if (current.portal || current.submission?.creatingAt) return fail("The application may exist on the portal; it can't be taken out of the batch.");
      const { submission: _s, batchId: _b, ...rest } = withoutFix(current);
      return touched({ ...rest, stage: "ready_to_submit" });
    }
    case "not_created": {
      if (current.stage !== "needs_fix" || current.needsFix?.action !== "check_portal") return fail("Nothing to check for this applicant.");
      const { submission: _s, ...rest } = withoutFix(current);
      return touched({ ...rest, stage: "ready_to_submit" });
    }
    case "location_missing": {
      if (current.stage !== "preparing" && current.stage !== "ready_to_submit") return fail("Only applicants not yet submitted are checked against the lists.");
      if (!event.reason?.trim()) return fail("Give the reason.");
      const { checklist: _c, ...rest } = current;
      return touched({ ...rest, stage: "needs_fix", needsFix: { reason: event.reason, action: "choose_village", fromStage: current.stage } });
    }
    default:
      return fail("Unknown event.");
  }
}

const EVENT_KEYS: Record<SubmissionEvent["type"], string[]> = {
  started: ["batchId"],
  creating: [],
  created: ["applicationId", "districtId", "byHand"],
  submitted: ["districtId"],
  failed: ["reason", "action"],
  stopped: [],
  not_created: [],
  location_missing: ["reason"],
};

/** Strict shape check for an event arriving over the wire; undefined when it looks right. */
export function submissionEventProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return "Send an event.";
  const e = body as Record<string, unknown>;
  const allowed = EVENT_KEYS[e.type as SubmissionEvent["type"]];
  if (!allowed) return "Unknown event type.";
  for (const key of Object.keys(e)) if (key !== "type" && !allowed.includes(key)) return `Unexpected field "${key}".`;
  for (const key of allowed) {
    const v = e[key];
    if (v === undefined) continue;
    if (key === "byHand" ? typeof v !== "boolean" : typeof v !== "string" || v.length > 300) return `"${key}" isn't valid.`;
  }
  if (e.type === "failed" && !SUBMISSION_FIX_ACTIONS.includes(e.action as never)) return "Unknown fix action.";
  return undefined;
}
