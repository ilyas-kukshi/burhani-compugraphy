import type { ApplicantSummary, Batch } from "@bc/contracts";

/** Fictional applicants for demos and tests. Any resemblance to real people is coincidental. */

export const SAMPLE_BATCHES: Batch[] = [
  { id: "b-2026-12-11", name: "Batch 11 Dec", createdAt: "2026-12-11T06:10:00.000Z" },
  { id: "b-2026-12-04", name: "Batch 4 Dec", createdAt: "2026-12-04T07:45:00.000Z" },
];

const B11 = "b-2026-12-11";
const B04 = "b-2026-12-04";

/** Who added each is filled in by sampleApplicant. */
export const SAMPLE_APPLICANTS: Array<Omit<ApplicantSummary, "createdBy">> = [
  // Preparing
  {
    id: "ap-01", source: "generated_form", stage: "preparing", checklist: { detailsMissing: 0, formGenerated: false, documents: { linked: false, checked: 0, total: 5 } }, updatedAt: "2026-12-11T09:12:00.000Z",
    oldName: { first: "PRIYANKA", middle: "MAHESH", last: "KULKARNI" },
    newName: { first: "PRIYANKA", middle: "ANIKET", last: "JOSHI" },
  },
  {
    id: "ap-02", source: "handwritten_form", stage: "preparing", checklist: { detailsMissing: 2, documents: { linked: false, checked: 0, total: 5 } }, updatedAt: "2026-12-11T08:40:00.000Z",
    oldName: { first: "MOHD", middle: "IQBAL", last: "ANSARI" },
    newName: { first: "MOHAMMED IQBAL", middle: "ABDUL", last: "ANSARI" },
  },
  {
    id: "ap-03", source: "generated_form", stage: "preparing", checklist: { detailsMissing: 0, formGenerated: true, documents: { linked: false, checked: 0, total: 5 } }, updatedAt: "2026-12-10T15:05:00.000Z",
    oldName: { first: "SUNITA", last: "GAIKWAD" },
    newName: { first: "SUNITA", middle: "RAJESH", last: "PAWAR" },
  },
  {
    id: "ap-04", source: "agent_typed_form", stage: "preparing", checklist: { detailsMissing: 0, documents: { linked: true, checked: 3, total: 5 } }, updatedAt: "2026-12-10T12:30:00.000Z",
    oldName: { first: "JOSEPH", middle: "ANTHONY", last: "D SOUZA" },
    newName: { first: "JOSEPH", middle: "ANTHONY", last: "DE SOUZA" },
  },
  {
    id: "ap-05", source: "generated_form", stage: "preparing", checklist: { detailsMissing: 0, formGenerated: true, documents: { linked: true, checked: 4, total: 5 } }, updatedAt: "2026-12-11T07:55:00.000Z",
    oldName: { first: "AARTI", middle: "VINOD", last: "SHINDE" },
    newName: { first: "AARTI", middle: "SAGAR", last: "MORE" },
  },
  {
    id: "ap-06", source: "handwritten_form", stage: "preparing", checklist: { detailsMissing: 0, documents: { linked: true, checked: 2, total: 5 } }, updatedAt: "2026-12-09T11:20:00.000Z",
    oldName: { first: "GANESH", last: "BHOIR" },
    newName: { first: "GANESH", middle: "DATTATRAY", last: "BHOIR" },
  },
  {
    id: "ap-07", source: "agent_typed_form", stage: "preparing", checklist: { detailsMissing: 1, documents: { linked: false, checked: 0, total: 5 } }, updatedAt: "2026-12-08T16:45:00.000Z",
    oldName: { first: "FATIMA", middle: "BANO", last: "SHAIKH" },
    newName: { first: "FATIMA", middle: "IMRAN", last: "QURESHI" },
  },
  // Ready to submit
  {
    id: "ap-08", source: "generated_form", stage: "ready_to_submit", updatedAt: "2026-12-11T10:05:00.000Z",
    oldName: { first: "ROHAN", middle: "SANJAY", last: "PATIL" },
    newName: { first: "ROHIT", middle: "SANJAY", last: "PATIL" },
  },
  {
    id: "ap-09", source: "handwritten_form", stage: "ready_to_submit", updatedAt: "2026-12-11T09:58:00.000Z",
    oldName: { first: "MEENAKSHI", last: "IYER" },
    newName: { first: "MEENAKSHI", middle: "SRINIVASAN", last: "RAGHAVAN" },
  },
  // Submitted
  {
    id: "ap-10", source: "generated_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T06:32:00.000Z",
    applicationId: "2651741652239600444521",
    oldName: { first: "RAVI", middle: "KUMAR", last: "SHARMA" },
    newName: { first: "RAVI", middle: "KUMAR", last: "VERMA" },
  },
  {
    id: "ap-11", source: "agent_typed_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T06:34:00.000Z",
    applicationId: "2652141882239500011277",
    oldName: { first: "SNEHAL", middle: "PRAKASH", last: "DESHMUKH" },
    newName: { first: "SNEHAL", middle: "NIKHIL", last: "CHAVAN" },
  },
  {
    id: "ap-12", source: "handwritten_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T06:36:00.000Z",
    applicationId: "2651741652239600444530",
    oldName: { first: "BALKRISHNA", middle: "VITHOBA", last: "SAWANT" },
    newName: { first: "BALKRISHNA", middle: "VITTHAL", last: "SAWANT" },
  },
  {
    id: "ap-13", source: "generated_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T06:38:00.000Z",
    applicationId: "2651741652239600444533",
    oldName: { first: "NEHA", last: "AGARWAL" },
    newName: { first: "NEHA", middle: "VIKRAM", last: "MALHOTRA" },
  },
  {
    id: "ap-14", source: "generated_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T08:02:00.000Z",
    applicationId: "2651741652239600444524",
    oldName: { first: "AMOL", middle: "DILIP", last: "JADHAV" },
    newName: { first: "AMOL", middle: "DILIP", last: "JADHAO" },
  },
  {
    id: "ap-15", source: "agent_typed_form", stage: "submitted", batchId: B11, updatedAt: "2026-12-11T08:04:00.000Z",
    applicationId: "2651741652239600444527",
    oldName: { first: "ZAINAB", middle: "HUSSAIN", last: "MERCHANT" },
    newName: { first: "ZAINAB", middle: "MURTAZA", last: "BOOKWALA" },
  },
  // Paid
  ...[
    ["SACHIN", "ARUN", "KADAM", "SACHIN", "ARUN", "KADAM PATIL", "2651741652239600442101"],
    ["POOJA", "", "NAIK", "POOJA", "SUDHIR", "PRABHU", "2651741652239600442104"],
    ["KISHORE", "BABURAO", "WAGH", "KISHOR", "BABURAO", "WAGH", "2651741652239600442107"],
    ["SHABNAM", "", "PATHAN", "SHABNAM", "JAVED", "KHAN", "2651741652239600442110"],
    ["VIJAY", "RAMCHANDRA", "LOKHANDE", "VIJAY", "RAMCHANDRA", "LOKHANDE", "2651741652239600442113"],
    ["DEEPA", "SURESH", "MENON", "DEEPA", "ARJUN", "NAIR", "2651741652239600442116"],
    ["TUKARAM", "", "SALVI", "TUKARAM", "MAHADEV", "SALVI", "2651741652239600442119"],
  ].map(([f1, m1, l1, f2, m2, l2, appId], i): Omit<ApplicantSummary, "createdBy"> => ({
    id: `ap-p${i + 1}`,
    source: (["generated_form", "handwritten_form", "agent_typed_form"] as const)[i % 3]!,
    stage: "paid",
    batchId: B04,
    applicationId: appId!,
    updatedAt: `2026-12-0${5 + (i % 3)}T1${i}:15:00.000Z`,
    oldName: m1 ? { first: f1!, middle: m1, last: l1! } : { first: f1!, last: l1! },
    newName: { first: f2!, middle: m2!, last: l2! },
    // Spec 0012: DGPS hasn't decided the first two yet.
    ...(i < 2 ? { dgps: { outcome: "pending" as const, message: "Your application is in process", checkedAt: "2026-12-10T01:42:00.000Z" } } : {}),
  })),
  // Approved by DGPS (spec 0012); registration numbers made up.
  ...[
    ["NILESH", "DATTA", "GHARAT", "NILESH", "DATTATRAY", "GHARAT", "2651741652239600442091", "M-26412091"],
    ["RUBINA", "", "SAYYED", "RUBINA", "IMRAN", "SAYYED", "2651741652239600442094", "M-26412094"],
  ].map(([f1, m1, l1, f2, m2, l2, appId, reg], i): Omit<ApplicantSummary, "createdBy"> => ({
    id: `ap-a${i + 1}`,
    source: "generated_form",
    stage: "approved",
    applicationId: appId!,
    updatedAt: `2026-12-0${8 + i}T01:4${i}:00.000Z`,
    oldName: m1 ? { first: f1!, middle: m1, last: l1! } : { first: f1!, last: l1! },
    newName: { first: f2!, middle: m2!, last: l2! },
    // The first was approved long ago and still isn't in the gazette (spec 0013).
    dgps: { outcome: "approved", registrationNumber: reg!, message: "Your application approved by DGPS.", checkedAt: `2026-12-0${8 + i}T01:4${i}:00.000Z`, decidedAt: i === 0 ? "2026-10-20T01:40:00.000Z" : `2026-12-0${8 + i}T01:4${i}:00.000Z` },
  })),
  // Printed in the gazette (spec 0013); registration numbers made up.
  ...[
    ["ARIF", "", "PATEL", "ARIF", "YUSUF", "PATEL", "2651741652239600442081", "M-26412081", "3390"],
    ["MEENA", "RAJU", "SHETTY", "MEENA", "RAJENDRA", "SHETTY", "2651741652239600442083", "M-26412083", "3390"],
  ].map(([f1, m1, l1, f2, m2, l2, appId, reg, batch], i): Omit<ApplicantSummary, "createdBy"> => ({
    id: `ap-g${i + 1}`,
    source: "generated_form",
    stage: "published",
    applicationId: appId!,
    updatedAt: `2026-12-1${1 + i}T01:4${i}:00.000Z`,
    oldName: m1 ? { first: f1!, middle: m1, last: l1! } : { first: f1!, last: l1! },
    newName: { first: f2!, middle: m2!, last: l2! },
    dgps: { outcome: "approved", registrationNumber: reg!, message: "Your application approved by DGPS.", checkedAt: `2026-12-1${1 + i}T01:4${i}:00.000Z`, decidedAt: "2026-12-01T01:40:00.000Z" },
    gazette: { batch: batch!, seenAt: `2026-12-1${1 + i}T01:4${i}:00.000Z` },
  })),
  // Rejected by DGPS (spec 0012).
  {
    id: "ap-r1", source: "handwritten_form", stage: "needs_fix", applicationId: "2651741652239600442097", updatedAt: "2026-12-10T01:43:00.000Z",
    needsFix: { reason: "Rejected by DGPS: Your application rejected by DGPS. Reason: affidavit name doesn't match the ID proof.", action: "review", fromStage: "paid" },
    dgps: { outcome: "rejected", message: "Your application rejected by DGPS. Reason: affidavit name doesn't match the ID proof.", checkedAt: "2026-12-10T01:43:00.000Z" },
    oldName: { first: "FARHAN", middle: "ABDUL", last: "QURESHI" },
    newName: { first: "FARHAN", middle: "ABDUL", last: "KURESHI" },
  },
  // Needs fix: one per fix action
  {
    id: "ap-20", source: "handwritten_form", stage: "needs_fix", updatedAt: "2026-12-10T10:10:00.000Z",
    needsFix: { reason: "Signature missing on the application form scan (new-name signature).", action: "replace_scan", fromStage: "preparing" },
    oldName: { first: "MANGESH", middle: "SHANKAR", last: "TAWDE" },
    newName: { first: "MANGESH", middle: "SHANKAR", last: "TAVDE" },
  },
  {
    id: "ap-21", source: "generated_form", stage: "needs_fix", updatedAt: "2026-12-09T14:25:00.000Z",
    needsFix: { reason: "Address is 112 characters; the portal allows 100.", action: "edit_details", fromStage: "preparing" },
    oldName: { first: "HARSHADA", middle: "MILIND", last: "KORGAONKAR" },
    newName: { first: "HARSHADA", middle: "TUSHAR", last: "MHATRE" },
  },
  {
    id: "ap-22", source: "agent_typed_form", stage: "needs_fix", updatedAt: "2026-12-11T09:30:00.000Z",
    needsFix: { reason: "Village unclear for pincode 400708: Airoli or Koparkhairne.", action: "choose_village", fromStage: "preparing" },
    oldName: { first: "IMRAN", last: "SAYYED" },
    newName: { first: "IMRAN", middle: "ASLAM", last: "SAYYED" },
  },
  {
    id: "ap-23", source: "generated_form", stage: "needs_fix", batchId: B11, updatedAt: "2026-12-11T06:40:00.000Z",
    needsFix: { reason: "Portal filling stopped: the document upload page didn't load.", action: "retry_automation", fromStage: "ready_to_submit" },
    oldName: { first: "SWATI", middle: "ANIL", last: "BHOSALE" },
    newName: { first: "SWATI", middle: "PRASAD", last: "GHORPADE" },
  },
  {
    id: "ap-24", source: "handwritten_form", stage: "needs_fix", updatedAt: "2026-12-08T13:00:00.000Z",
    needsFix: { reason: "Folder not found: it may have been moved or renamed.", action: "relink_folder", fromStage: "preparing" },
    oldName: { first: "NARAYAN", middle: "GOPAL", last: "KAMAT" },
    newName: { first: "NARAYAN", middle: "GOPAL", last: "KAMATH" },
  },
  {
    id: "ap-25", source: "agent_typed_form", stage: "needs_fix", batchId: B11, updatedAt: "2026-12-11T08:15:00.000Z",
    applicationId: "2651741652239600444536",
    needsFix: { reason: "Flagged in review: new surname spelling to confirm with the customer.", action: "review", fromStage: "submitted" },
    oldName: { first: "RUKHSANA", middle: "ABBAS", last: "LOKHANDWALA" },
    newName: { first: "RUKHSANA", middle: "SAJID", last: "RANGWALA" },
  },
  {
    id: "ap-26", source: "handwritten_form", stage: "needs_fix", batchId: B11, updatedAt: "2026-12-11T07:05:00.000Z",
    needsFix: { reason: "May have been created on the portal; check before retrying.", action: "check_portal", fromStage: "ready_to_submit" },
    oldName: { first: "SADIQ", middle: "HUSAIN", last: "PATEL" },
    newName: { first: "SADIQ", middle: "HUSAIN", last: "PATELWALA" },
  },
];
