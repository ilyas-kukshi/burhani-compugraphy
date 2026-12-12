import type { SubmissionProblem } from "@bc/core";

/** One applicant can't go on; the runner records the problem and moves to the next. */
export class SubmissionStopped extends Error {
  constructor(readonly problem: SubmissionProblem) {
    super(problem.kind);
    this.name = "SubmissionStopped";
  }
}

/** The portal login ended (or was never there). The runner pauses until the operator logs in again. */
export class PortalLoggedOut extends Error {
  constructor() {
    super("Not logged in to Aaple Sarkar.");
    this.name = "PortalLoggedOut";
  }
}
