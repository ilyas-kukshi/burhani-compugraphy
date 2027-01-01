import { DGPS_SERVICE_CHANGE_IN_NAME, parseDgpsStatus } from "@bc/core";

/** What the hidden window shows after the search (spec 0027). */
export interface PageSeen {
  html: string;
  /** The application ID in the page's box. */
  applicationId: string;
  service: string;
  picturesMissing: number;
}

/** Why this page mustn't be given to the customer; undefined when it's the right one. `stop`: DGPS is failing. */
export function approvalPageProblem(seen: PageSeen, applicationId: string, registrationNumber: string): { reason: string; stop: boolean } | undefined {
  if (!/id="txtApplicant"/.test(seen.html)) return { reason: "DGPS didn't answer. Try again later.", stop: true };
  if (seen.applicationId.trim() !== applicationId || seen.service !== DGPS_SERVICE_CHANGE_IN_NAME) return { reason: "DGPS's page shows another application.", stop: false };
  const answer = parseDgpsStatus(seen.html);
  if (answer.outcome !== "approved") return { reason: `DGPS's page doesn't say approved${answer.message ? `: "${answer.message}"` : ""}.`, stop: false };
  if (answer.registrationNumber !== registrationNumber) return { reason: `DGPS's page shows ${answer.registrationNumber}, not ${registrationNumber}.`, stop: false };
  if (seen.picturesMissing) return { reason: "DGPS's page didn't load fully. Try again.", stop: false };
  return undefined;
}
