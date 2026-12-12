/**
 * The desktop app's portal window and submission runs, as its screens see them (spec 0005). Like
 * FolderView, this stays on the operator's computer: passed between the app's own processes, never sent
 * to the server.
 */

/** The strip: is Aaple Sarkar ready to submit? */
export type PortalState = "checking" | "ready" | "needs_service" | "logged_out" | "unreachable";

export type RunStep = "checking" | "open_form" | "fill" | "preview" | "create" | "read_id" | "upload" | "summary" | "reopen" | "save" | "replace" | "done";

export interface RunView {
  batchId: string;
  total: number;
  progress?: {
    /** 1-based. */
    index: number;
    total: number;
    applicantId: string;
    step: RunStep;
    paused?: boolean;
  };
  /** The applicant in progress, e.g. "ANITA PATIL". */
  name?: string;
  stopping: boolean;
  /** Waiting for the operator to log in to Aaple Sarkar again. */
  paused: boolean;
  /** Present once finished. */
  result?: { submitted: string[]; failed: string[]; skipped: string[]; notStarted: string[]; stopped: boolean };
}

/** A run that was going when the app closed. */
export interface InterruptedRun {
  batchId: string;
  applicantIds: string[];
  /** 1-based position it had reached. */
  reached: number;
}

/** One step in "What happened". */
export interface JournalLine {
  /** ISO 8601. */
  at: string;
  step: RunStep | "skipped" | "failed" | "paused";
  note?: string;
  /** data: URL of the portal window when a step failed. */
  screenshot?: string;
}

/** Live lists read from the portal, keyed "district", "taluka:<districtId>", "village:<talukaId>". */
export type LiveLists = Record<string, { at: string; options: Array<{ id: string; name: string }> }>;
