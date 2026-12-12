import type { SlotId } from "@bc/contracts";

/**
 * Where the portal lives and what its pages are called (docs/portals/gazette-name-change.md). The real
 * addresses are the defaults; tests pass the fake portal's. Every selector is in this file, so a changed
 * page on the government site is fixed in one place.
 */
export interface PortalUrls {
  /** Aaple Sarkar, where the operator logs in. */
  aapleSarkar: string;
  /** The gazette site the service hands over to. */
  gazette: string;
}

export const REAL_PORTAL: PortalUrls = {
  aapleSarkar: "https://aaplesarkar.mahaonline.gov.in",
  gazette: "https://gazette.mahaonline.gov.in",
};

export const SERVICE_ID = "2239";
/** The sub-department that offers the gazette services. */
export const SUB_DEPARTMENT = "DGPS";

export const paths = {
  /** The logged-in home ("/en" shows the public home even when logged in). Has the transaction history. */
  aapleHome: "/en/Forms/Home",
  aapleLogin: "/en/Login/Login",
  /** Industries, Energy and Labour Department's services (the link on the logged-in home; seen 12 Dec 2026). */
  department: "/en/Department/NotifiedServices?str=2F09BF67795D3D874F709BF6644642113D2888325892D15A",
  callService: "/en/Department/CallService",
  /** The gazette site's change-of-name page; visiting it (with the hand-off's str) fills the account's name and mobile on the form. */
  nameLanding: (str: string) => `/Name?str=${encodeURIComponent(str)}`,
  form: "/Name/ChangeInName?LangID=1",
  reopen: (username: string, applicationId: string, districtId: string) =>
    `/Name/ChangeInName?LoginName=${encodeURIComponent(username)}&Appid=${encodeURIComponent(applicationId)}&Dist=${encodeURIComponent(districtId)}&Isold=False`,
  history: "/TransactionHist",
};

export const sel = {
  /** Something only a logged-in Aaple Sarkar page has. */
  aapleLoggedIn: "a[href*='Logout' i], a[href*='LogOff' i], a[href*='SignOut' i]",
  /** On the department page: sub-department list, the services' radio buttons, its form. */
  departmentList: "#ddlDepartment",
  serviceRadio: (serviceId: string) => `input[name='radServices'][value='${serviceId}']`,
  departmentForm: "#TheForm",
  /** The account holder's name, filled by the portal once the hand-off is complete. */
  accountName: "#FullName",
  /** The preview dialog the first Proceed opens; its read-only boxes repeat the names. */
  preview: "#divPopup",
  previewNewFirst: "#FormsPH_lbl_NewFname",
  previewNewLast: "#FormsPH_lbl_Lname",
  /** The portal's message box (jquery.msgBox), used for its form errors. */
  messageBox: ".msgBoxContent",
  form: "#frmName",
  openCategory: "#OpenCategory",
  salutation: "#ddSalutation",
  gender: "#Gender",
  dob: "#DOB",
  district: "#DistrictId",
  taluka: "#TalukaId",
  village: "#VillageId",
  declaration: "#ChkAccept",
  proceed: "#btnProceed",
  applicationId: "input[name='ApplicationID'], #ApplicationID",
  photo: "#Photoupload",
  uploadSubmit: "#btnDocuments",
  pressAttachContinue: "#btnContinue, input[value='Continue' i], button[id*='Continue' i]",
} as const;

/** Upload page slots: checkbox chk_<group>_<id> + file input file_<group>_<id>. The photo has its own input. */
const SLOT_ON_PORTAL: Record<Exclude<SlotId, "photo">, [group: number, id: number]> = {
  "photo_proof:driving-licence": [1, 2606],
  "photo_proof:pan": [1, 2608],
  "photo_proof:election-card": [1, 2610],
  "photo_proof:passport": [1, 2612],
  "photo_proof:aadhaar": [1, 2756],
  "address_proof:ration-card": [2, 1586],
  "address_proof:electricity-bill": [2, 1587],
  "address_proof:aadhaar": [2, 2614],
  "age_proof:birth-certificate": [4, 2616],
  "age_proof:lc-bonafide": [4, 2618],
  "legal:affidavit": [9, 1611],
  "legal:leaving-certificate": [9, 2936],
  "legal:birth-certificate": [9, 2938],
  "legal:marriage-certificate": [9, 2762],
  application_form: [10, 2622],
};

/** The checkbox and file input for a slot on the upload page. */
export function uploadSlot(slot: SlotId): { checkbox?: string; input: string } {
  if (slot === "photo") return { input: sel.photo };
  const [group, id] = SLOT_ON_PORTAL[slot];
  return { checkbox: `#chk_${group}_${id}`, input: `#file_${group}_${id}` };
}
