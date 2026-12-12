import type { PersonRef } from "../../access.js";

/** Paying and receipts (spec 0006). */

/** What the server keeps about a payment: no files (the receipt stays on the operator's computer). */
export interface PaymentRecord {
  /** dd/mm/yyyy, as Aaple Sarkar's list shows the payment date. */
  paidOn: string;
  /** Rupees, when the portal showed it. */
  amount?: number;
  /** The portal's payment or transaction reference, when shown. */
  reference?: string;
  /** ISO 8601: when the app recorded it. */
  recordedAt: string;
  recordedBy: PersonRef;
}

export type RecordPaymentRequest = Pick<PaymentRecord, "paidOn" | "amount" | "reference">;

/** One row of Aaple Sarkar's list of applications. Read on the operator's computer, never sent. */
export interface PortalPaymentRow {
  applicationId: string;
  service?: string;
  /** dd/mm/yyyy when paid; absent while unpaid. */
  paidOn?: string;
  status?: string;
  /** Absolute address of the row's "Payment Receipt → Download" link. */
  receiptUrl?: string;
}

/** The strip while paying one applicant (desktop only). */
export interface PayView {
  applicantId: string;
  /** e.g. "ANITA SHAH" */
  name: string;
  applicationId: string;
  step:
    /** Opening the payment summary and going through the gateway. */
    | "opening"
    /** The UPI QR is showing: scan to pay. */
    | "qr"
    /** A gateway step wasn't where expected: the operator continues in the window. */
    | "manual"
    /** Reading the portal's list. */
    | "checking"
    /** The portal doesn't show the payment yet. */
    | "not_yet"
    | "paid"
    | "failed";
  message?: string;
  /** ISO 8601, while the QR is showing (5 minutes). */
  qrExpiresAt?: string;
}
