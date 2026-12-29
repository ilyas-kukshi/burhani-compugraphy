import type { Applicant, ApplicantDetails, ApplicantSummary } from "@bc/contracts";
import { formFingerprint } from "@bc/core";
import { SAMPLE_PEOPLE } from "./samplePeople.js";

const OWNER = { id: SAMPLE_PEOPLE[0]!.id, name: SAMPLE_PEOPLE[0]!.name! };
const HUZAIFA = { id: SAMPLE_PEOPLE[1]!.id, name: SAMPLE_PEOPLE[1]!.name! };

const ADDRESSES = [
  "FLAT 12, SAI KRUPA CHS, SECTOR 8, AIROLI, NAVI MUMBAI",
  "ROOM 4, SHIVAJI CHAWL, KOPRI COLONY, THANE EAST",
  "B 302, GREEN VALLEY, GHODBUNDER ROAD, THANE WEST",
  "HOUSE 17, MAIN ROAD, AMBEGAON, PUNE",
];

/** The address that is too long for the portal (applicant ap-21 in Needs fix). */
const TOO_LONG = "FLAT NO 1204, B WING, SAI KRUPA CO OPERATIVE HOUSING SOCIETY, PLOT NO 23, SECTOR 8, AIROLI, NAVI MUMBAI";

/** A real place from the bundled Aaple Sarkar lists. */
const AIROLI = { district: { id: "517", name: "Thane" }, taluka: { id: "4165", name: "Thane" }, village: { id: "901204", name: "Airoli" } };

const SAME_DOCUMENTS = "1".repeat(64);

/** Sample details for a sample applicant, consistent with its summary. */
export function sampleApplicant(summary: Omit<ApplicantSummary, "createdBy">, index: number): Applicant {
  const details: ApplicantDetails = {
    source: summary.source,
    oldName: summary.oldName,
    newName: summary.newName,
    reason: summary.id === "ap-02" ? "" : "FOR PERSONAL REASONS",
    address: summary.id === "ap-21" ? TOO_LONG : ADDRESSES[index % ADDRESSES.length]!,
    pincode: summary.id === "ap-02" ? "" : "400708",
    formMobile: "",
    minor: false,
    // Past Preparing they have a location, except ap-09, which shows the confirmation asking for one.
    location: summary.stage === "preparing" || summary.id === "ap-09" ? {} : AIROLI,
  };
  const generated = summary.checklist?.formGenerated === true || (summary.source === "generated_form" && summary.stage !== "preparing");
  const rejected = summary.dgps?.outcome === "rejected";
  const by = index % 3 === 1 ? HUZAIFA : OWNER;
  return {
    ...summary,
    details,
    ...(generated ? { formFingerprint: formFingerprint(details) } : {}),
    // Ready to submit means the folder was checked and in order (spec 0021 shows it).
    // So was the folder of a DGPS rejection, whose documents haven't changed since (spec 0025).
    ...(summary.stage === "ready_to_submit" || rejected
      ? {
          documents: {
            report: {
              folderFound: true,
              slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"],
              fileProblems: 0,
              ...(rejected ? { contents: SAME_DOCUMENTS } : {}),
            },
            reportedAt: summary.updatedAt,
            confirmations: [],
            signatureMarks: [],
          },
        }
      : {}),
    ...(rejected ? { filedDocuments: SAME_DOCUMENTS } : {}),
    // On the portal, as a real submission leaves it (spec 0005).
    ...(summary.applicationId
      ? { portal: { applicationId: summary.applicationId, districtId: AIROLI.district.id, serviceId: "2239", createdAt: summary.updatedAt, createdBy: by } }
      : {}),
    // Paid, approved and DGPS-rejected ones have their payment recorded (spec 0006).
    ...(summary.stage === "paid" || summary.stage === "approved" || summary.dgps
      ? { payment: { paidOn: "05/12/2026", recordedAt: summary.updatedAt, recordedBy: by } }
      : {}),
    version: 1,
    createdAt: summary.updatedAt,
    createdBy: by,
    updatedBy: by,
  };
}
