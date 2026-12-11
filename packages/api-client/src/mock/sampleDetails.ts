import type { Applicant, ApplicantDetails, ApplicantSummary, GazetteSettings } from "@bc/contracts";
import { formFingerprint } from "@bc/core";

export const SAMPLE_SETTINGS: GazetteSettings = { formMobile: "9876543210" };

const ADDRESSES = [
  "FLAT 12, SAI KRUPA CHS, SECTOR 8, AIROLI, NAVI MUMBAI",
  "ROOM 4, SHIVAJI CHAWL, KOPRI COLONY, THANE EAST",
  "B 302, GREEN VALLEY, GHODBUNDER ROAD, THANE WEST",
  "HOUSE 17, MAIN ROAD, AMBEGAON, PUNE",
];

/** The address that is too long for the portal (applicant ap-21 in Needs fix). */
const TOO_LONG = "FLAT NO 1204, B WING, SAI KRUPA CO OPERATIVE HOUSING SOCIETY, PLOT NO 23, SECTOR 8, AIROLI, NAVI MUMBAI";

/** Sample details for a sample applicant, consistent with its summary. */
export function sampleApplicant(summary: ApplicantSummary, index: number): Applicant {
  const details: ApplicantDetails = {
    source: summary.source,
    oldName: summary.oldName,
    newName: summary.newName,
    reason: summary.id === "ap-02" ? "" : "FOR PERSONAL REASONS",
    address: summary.id === "ap-21" ? TOO_LONG : ADDRESSES[index % ADDRESSES.length]!,
    pincode: summary.id === "ap-02" ? "" : "400708",
    formMobile: SAMPLE_SETTINGS.formMobile,
    minor: false,
    location: {},
  };
  const generated = summary.checklist?.formGenerated === true || (summary.source === "generated_form" && summary.stage !== "preparing");
  return { ...summary, details, ...(generated ? { formFingerprint: formFingerprint(details) } : {}) };
}
