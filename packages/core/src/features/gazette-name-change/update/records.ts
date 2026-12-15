import type { Applicant } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";
import { reconcileStage } from "../documents/readiness.js";

/**
 * Changing a submitted application (spec 0010). Pure, so the backend and the sample client agree.
 * A change keeps the application's ID and batch: the next Submit updates it on the portal.
 */
export type ChangeResult = { ok: true; applicant: Applicant } | { ok: false; message: string };

/** Change: Submitted (not paid) → Ready to submit, or Preparing if its documents aren't ready. */
export function changeRequestedRecord(current: Applicant, { by, now }: ChangeContext): ChangeResult {
  if (current.archived) return { ok: false, message: "It's archived; an Owner can restore it." };
  if (current.stage === "paid" || current.payment) return { ok: false, message: "This application is paid; it can't be changed." };
  if (current.portalUpdate) return { ok: true, applicant: current };
  if (current.stage !== "submitted" || !current.portal) return { ok: false, message: "Only submitted applications can be changed this way." };
  const { submission: _s, needsFix: _n, ...rest } = current;
  return {
    ok: true,
    applicant: reconcileStage({
      ...rest,
      stage: "ready_to_submit",
      portalUpdate: { requestedAt: now, requestedBy: by, edited: false },
      version: current.version + 1,
      updatedAt: now,
      updatedBy: by,
    }),
  };
}

/** Cancel change: back to Submitted, as long as nothing was edited since. The portal wasn't touched. */
export function changeCancelledRecord(current: Applicant, { by, now }: ChangeContext): ChangeResult {
  if (!current.portalUpdate) return { ok: false, message: "No change is waiting for this application." };
  if (current.portalUpdate.edited) return { ok: false, message: "It was edited since; submit the update instead." };
  if (current.submission) return { ok: false, message: "The update has started; let it finish." };
  const { portalUpdate: _u, needsFix: _n, checklist: _c, ...rest } = current;
  return { ok: true, applicant: { ...rest, stage: "submitted", version: current.version + 1, updatedAt: now, updatedBy: by } };
}
