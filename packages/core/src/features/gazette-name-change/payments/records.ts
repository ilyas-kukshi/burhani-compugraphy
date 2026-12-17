import type { Applicant, RecordPaymentRequest } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";
import { isPortalDate } from "./history.js";

export type PaymentResult = { ok: true; applicant: Applicant } | { ok: false; code: "invalid" | "conflict"; message: string };

/** Problems with a payment arriving over the wire; undefined when it looks right. */
export function paymentProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return "Send the payment.";
  const p = body as Record<string, unknown>;
  for (const key of Object.keys(p)) if (!["paidOn", "amount", "reference"].includes(key)) return `Unexpected field "${key}".`;
  if (!isPortalDate(p.paidOn)) return "The payment date should be dd/mm/yyyy.";
  if (p.amount !== undefined && (typeof p.amount !== "number" || !(p.amount > 0) || p.amount > 100_000)) return "The amount isn't valid.";
  if (p.reference !== undefined && (typeof p.reference !== "string" || !/^[\w\-/.]{1,100}$/.test(p.reference))) return "The reference isn't valid.";
  return undefined;
}

/**
 * → Paid, with the payment date the portal shows (spec 0006): any application on the portal, since the
 * portal is the authority (Submitted, Needs fix after creation, a change waiting to be sent). Recording the same payment again
 * changes nothing; a Paid applicant never goes back. Doesn't bump `version`.
 */
export function paidRecord(current: Applicant, input: RecordPaymentRequest, { by, now }: ChangeContext): PaymentResult {
  const problem = paymentProblem(input);
  if (problem) return { ok: false, code: "invalid", message: problem };
  if (current.stage === "paid") return { ok: true, applicant: current };
  // Spec 0012: DGPS has decided (Approved, or rejected into Needs fix): the payment is long recorded.
  if (current.stage === "approved" || current.stage === "published" || current.dgps?.outcome === "rejected") return { ok: true, applicant: current };
  // The portal is the authority: once it shows the application paid, it's Paid, whatever the app was
  // doing with it (Submitted, a change waiting to be sent (spec 0010), or Needs fix after creation).
  if (!current.portal) return { ok: false, code: "invalid", message: "Only applications on the portal can be paid." };
  const { portalUpdate: _u, needsFix: _n, checklist: _c, submission: _s, ...rest } = current;
  return {
    ok: true,
    applicant: {
      ...rest,
      stage: "paid",
      payment: {
        paidOn: input.paidOn,
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
        ...(input.reference ? { reference: input.reference } : {}),
        recordedAt: now,
        recordedBy: by,
      },
      updatedAt: now,
    },
  };
}
