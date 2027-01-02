# Portal notes: Gazette "Change in Name" (Aaple Sarkar → DGPS gazette site)

Findings from manual dry runs on 2026-12-11. The portal is a government site and can change
without notice; treat every selector and URL here as something to re-verify.

## Flow

1. **Aaple Sarkar login**: `aaplesarkar.mahaonline.gov.in`. Username, password, CAPTCHA, district.
   Done by the operator; automation never enters passwords or solves CAPTCHAs.
2. **Service selection**: Industries, Energy and Labour Department → sub-department
   `DGPS` (Directorate of Government Printing and Stationary) → service `2239`
   "Gazzette Part 2 for Change in Name". (2238 = religion, 2240 = DOB, 2456 = Sankirna.)
3. **Handoff to gazette site**: "Proceed" calls `POST /en/Department/CallService`, whose response is
   a URL `gazette.mahaonline.gov.in/Home/DHome?str=…&ns=2239&…` and the page tries to open it in a
   new tab. The token was identical across calls within one login, but **changes with each login** (seen 11 Dec 2026), so it can't be saved and reused. Open it in the same tab (https).
4. **Gate page** `/Name`: language (English), "Download Form" (only sets a client-side flag
   `HdnIsDownloaded`), "I accept above conditions", Next → JS `confirm()` → `/Name/ChangeInName?LangID=1`.
   After the handoff, `/Name/ChangeInName?LangID=1` can be opened directly.
5. **Form** `/Name/ChangeInName` (see fields below). Proceed → `ValidateData()`; first click shows a
   preview dialog, **second click submits** `#frmName` (multipart POST). The application is created here.
6. **Upload page** `/Document?str=…`. Each page carries its own hidden `ApplicationID`, so several
   tabs in one session do not interfere (verified with two concurrent applications).
7. **Payment summary** `/MakePayment/Summary?str=…`. Shows ApplicationID, applicant, address,
   district, department fee (₹700 from 1 Jan 2027, ₹500 before; see "Fee and rules from 1 Jan 2027"). "Proceed To Payment" posts a self-contained form (ApplicationID,
   DistrictID, ServiceID, amount…).
8. **Gateway** `molpg.mahaonline.gov.in/PGREQ/PaymentMode.aspx`: Wallet/UPI tab is empty; use
   **Net Banking → "Pay Gov India (All banks)"** → confirmation (`Request.aspx`, `#CPH_btnSubmit`) →
   **BillDesk** (`pgi.billdesk.com`) → UPI → "Show QR" (expires in 5 min). Layout varies between
   loads; locate buttons by text, not position. Each attempt creates a new BillDesk order; an
   unpaid attempt does not block a retry.

## Form fields (`/Name/ChangeInName`)

| Field | id / name | Notes |
|---|---|---|
| Category | `OpenCategory`, `IsBackward`, `OBCCategory`, `isMinor` (checkboxes) | One of the first three required. Backward reveals `CasteId` (SBC/ST/VJ/SC/NT) |
| Salutation | `ddSalutation` | `changeSalutation()` sets Gender automatically |
| Full name, Full name (Marathi), Mobile | `FullName`, `FullName_LL`, `Mobile` | **Disabled, pre-filled from the logged-in account** |
| Birth date | `DOB` (readonly, dd/mm/yyyy) | Call `DOBlur()` to compute age; must be 18+ unless Minor |
| Gender | `Gender` | M / F / T |
| Landline | `LandLine` | optional, max 11 |
| Address | `Address` | **max 100 chars** |
| Email | `EmailID` | required; regex requires a known TLD |
| Aadhaar | `Uid` | optional |
| District → Taluka → Village | `DistrictId` → `TalukaId` → `VillageId` | Cascading; each loads via `GET /Religion/FillDropDownList?id=<parent id>&key=SubDistrict` (talukas of a district) or `key=Village` (villages of a taluka), returning `[{Text, Value}]` (~1–3 s). `DistrictId` has 36 districts plus a "Select One" placeholder. |
| Pincode | `PinCode` | must match `^4\d{5}$` |
| Old name | `FrmFirstName`, `FrmMiddleName`, `FrmLastName` | first name required |
| New name | `ToFrtName`, `ToMiddleName`, `ToLastName` | first name required |
| Reason | `Reasion` | required, max 500 (we limit it to 100) |
| Declaration | `ChkAccept` | sworn declaration; enables `btnProceed` |

## Upload page (`/Document`)

Photo: `Photoupload`, JPEG, **width exactly 160 px, height 200–212 px**, 5 KB–1 MB on the portal
(business rule: 5–20 KB). Documents: JPG/PDF ≤ 1 MB. Each slot = checkbox `chk_<grp>_<id>` +
file input `file_<grp>_<id>`; submit `btnDocuments` (`validate_final()`).

| Group | Slot ids |
|---|---|
| 1 Photo proof | 2606 Driving licence, 2608 PAN, 2610 Election card, 2612 Passport, 2756 Aadhaar |
| 2 Address proof | 1586 Ration card, 1587 Electricity bill, 2614 Aadhaar |
| 4 Age proof (minor) | 2616 Birth certificate, 2618 LC / Bonafide |
| 9 Legal document | 1611 Affidavit, 2936 Leaving certificate, 2938 Birth certificate, 2762 Marriage certificate |
| 10 Application form | 2622 Downloaded application form |

Files can be attached programmatically (Playwright `setInputFiles`); no OS file picker needed.

## History and recovering an unpaid application

- Gazette site history (`/TransactionHist`, data from `/TransactionHist/GetData`) **returns a server
  error** for this account (likely too many records). Aaple Sarkar's history lists "Payment Pending"
  rows but has no pay action, and some applications didn't appear there at all.
- **Recovery route that works** (after the Aaple Sarkar → gazette handoff in the same session):
  `/Name/ChangeInName?LoginName=<username>&Appid=<applicationId>&Dist=<districtId>&Isold=False`
  opens the saved application **pre-filled and editable**. Proceed → `/Aspx/PressAttach.aspx`
  lists already-uploaded documents (View / Delete / Add) → Continue → payment summary with the
  **same ApplicationID**.
- Therefore store **applicationId + districtId + serviceId** for every application at creation time.
  The payment-summary URL is a convenient shortcut (it reopened fine ~30 min later) but not essential.

## Seen on the real portal, 12 Dec 2026 (logged in)

- **Logged-in home** is `/en/Forms/Home` (logout link `/en/Login/LogOff`). `/` and `/en` show the public
  home even when logged in, so they can't tell whether someone is logged in. The logged-in home also lists
  every application with its ID ("Your transaction history"): used for "Check portal".
- **Hand-off**: the Industries, Energy and Labour Department page
  (`/en/Department/NotifiedServices?str=2F09…D15A`, linked from the home page) has `form#TheForm` with
  `Department=LabDept`, `Client_Code` (select `#ddlDepartment`, choose `DGPS`, which loads the services
  as radio buttons `radServices` via `/en/Department/BindServices`), `HdnRbtnVal=1` and a one-time
  `HdnToken`. Proceed posts the serialized form to `/en/Department/CallService`; the answer is a JSON
  string `http://gazette.mahaonline.gov.in/Home/DHome?str=…` (http, for an https site), which the page
  opens with `window.open(url, "_blank")`. Loading it directly works (no referrer needed).
- **Gazette side**: DHome redirects to `/Home?str=S`, whose links carry the same `str`
  (`/Name?str=S`, `/TransactionHist?str=S`). **Opening `/Name?str=S` is what fills the account holder's
  name and mobile on the form**; `/Name/ChangeInName?LangID=1` opened without it shows them empty, and the
  portal refuses the form ("Please Enter Full Name."). After that, the form opens directly.
- **Form errors** go to a message box (`$.msgBox`, `.msgBoxContent`), lines like "- Please enter valid
  Email Id."; date-of-birth problems use `alert()`.
- **Preview**: the first successful Proceed opens a jQuery UI dialog `#divPopup` whose read-only boxes
  repeat the names (`#FormsPH_lbl_NewFname`, `#FormsPH_lbl_Lname`, …); the second Proceed submits.
- **Taluka and village lists** (`FillTaluka()` / `FillVillage()` → `FillDropdownList`): the page asks
  `/Religion/FillDropDownList?id=<parent>&key=SubDistrict|Village` and only then replaces the list box
  ("Select One" is value `-1`). Until the answer arrives (100–500 ms) the box keeps its old options, and a
  new form opens with an unrelated village already in the village box ("Kari", 901109). So the app reads
  the lists with the same request, never from the boxes, and waits for the box to contain its choice.
  Mumbai City → taluka Mumbai City (9004) → village Mumbai City (900004).
- **Salutations** (`#ddSalutation`, values are ids): Shrimati, Kumar, Mr., Shri, Kumari, Ms, Mrs.
  Gender: M, F, T. District list starts with "Select One".

## Paying (spec 0006)

- **The list on the logged-in home** (`/en/Forms/Home`) is the only source for "paid". Columns, read by
  header name: Sr.No, Application ID, Service Name, Payment Date, Current Status, Pending User Action,
  Payment Receipt (a "Download" link once paid), Department Dashboard.
- **Getting to the QR**: reopen the saved application → Proceed To Payment → molpg `PaymentMode.aspx` →
  Net Banking → "Pay Gov India (All banks)" → `Request.aspx` (`#CPH_btnSubmit`) → BillDesk → UPI →
  "Show QR". The QR expires in 5 minutes. The layout changes between visits, so the app finds each
  button by its words; where a step's words aren't found it stops and leaves the window to the operator.
- **Shortcut**: the app keeps each application's payment-summary address (`/MakePayment/Summary?str=…`)
  on that computer when it reaches it, and Pay opens it directly. Before using it, the app checks that
  the page shows that application ID. Otherwise it goes the long way and keeps the new address.
  Still to see on the real portal: whether an address saved under one login works after the next login.
- The app never approves or completes a payment: the operator scans with their phone.
- The receipt link is fetched in the logged-in window: a PDF is saved as-is, a page is printed to PDF.
  Saved as `receipt-<application ID>.pdf` in the applicant's folder.

### Seen on the real portal, 12 Dec 2026 evening (logged in)

- The list has 14 columns: Sr.No, Application ID, Service Name, Payment Date (`dd/mm/yyyy`, empty until
  paid), Current Status ("Payment Pending" → "Under Scrutiny" once paid), Pending User Action, Payment
  Receipt, Department Dashboard, Maximum Days For Issuing Certificate, Expected Service Delivery Date,
  Actual Service Delivery Date, Appeal, Rejection Status, Download Certificate.
- **Payment Receipt → Download** (`/en/PaymentReceipt/Receipt?str=…`, on every row, paid or not) opens
  the **same empty page for every application**: blank boxes and the "Use the Application Id to track…"
  note, no ID or amount (checked for payments of 11 and 12 Dec). So the app records Paid from the list
  and saves a receipt only if the page shows that application ID; otherwise it says no receipt was shown.
- A payment made outside Pay (Open on portal) appears in the list right away; the app now checks the
  list when the portal window is closed, when the login is confirmed, and every 5 minutes.

### Attached-documents page (`/Aspx/PressAttach.aspx`), seen 12 Dec 2026 on an unpaid application

- Reached only through the reopened form (Proceed, preview, Proceed); opening it directly redirects away.
  The reopened form is in update mode: hidden `IsUpdate=True`, `IsInsert=False`, `ApplicationId=<same>`.
- Shows "Your Application Id : …" and a grid `#AttachmentDisplayGrid`: Document Type, Related Document,
  File Name, Original FileName, Information, View, Delete.
- **View** (`__doPostBack('AttachmentDisplayGrid$ctlNN$LinkButton1')`) returns the file itself
  (`content-disposition: attachment`).
- **Delete** (`__doPostBack('AttachmentDisplayGrid$ctlNN$lnbkDelete')`): no confirmation; reloads.
- **Add** (ASP.NET postback, `#Add`): `#ddlDocumentCategory` (1 Photo Proof, 2 Address Proof, 4 Age Proof,
  9 Legal Document, 10 Application Form, 11 Photo) → `#DropAttach` filled by an AJAX cascading list
  whose options all carry the category number as value; the choice travels by name in
  `#CascadingDropAttach_ClientState` ("9:::Affidavit:::") → `#FileUpload1` → optional `#txt_DocInfo`
  (the first upload sets "LegalDocument" etc.) → Add. "Upload only .jpeg, .jpg file of size upto 1MB."
- After each Add (or Delete) the page comes back with the **last choice still selected** (e.g. Address
  Proof → Adhar Card) and choosing a new Document Type leaves that old Related Document list in place
  until the new one arrives. The app waits until every option carries the new type's number before
  choosing (fixed 15 Dec 2026, after a Retry failed at the application form).
- **Related Document options, every type** (read 15 Dec 2026 on a dummy application; option values are
  the type's number):
  - 1 Photo Proof: Adhar Card, Driving licence, **PanCard** (one word), Election Card, Passport
  - 2 Address Proof: Adhar Card, Ration Card, Electricity Bill
  - 4 Age Proof(In Case of Minor): Birth Certificate, LC / Bonafide certificate
  - 9 Legal Document: Marriage Certificate, Affidavit, Leaving Certificate, Birth Certificate
  - 10 Application Form: Downloaded Application Form
  - 11 Photo: Photo
- Documents from the first upload page can be PDF, and their Related Document column may just repeat
  the type ("Address Proof", "Photo Proof", "Application Form").
- **Continue** is `#Countinue` (sic) → payment summary.
- **Per-application hand-off**: Aaple Sarkar's list calls `/en/Department/GridCallService?Serviceid=2239&
  UlbId=NA&ULBDistrict1=NA&Appid=<id>`, which answers a gazette `DHome?str=…&Appid=<id>` address.
- The gazette site's Transaction History grid has "Pay Slip" (paid) and "View Application" links; its
  data request failed for this account earlier. Possibly the real receipt; not yet checked.

### Paid or not, for every application (seen 12 Dec 2026, late)

- Aaple Sarkar's logged-in list shows only the **5 newest** applications (hidden fields: PageSize 5,
  TotalRecords 6191 for this account). Its hidden paging/search posts **log the session out**; don't use
  them.
- The gazette **Pay Slip** answers for any of the account's applications by ID, with plain GETs:
  `GET /en/Department/GridCallService?Serviceid=2239&UlbId=NA&ULBDistrict1=NA&Appid=<id>` (Aaple Sarkar,
  JSON) → gazette `DHome?…&Appid=<id>` (logs the gazette site in) →
  `GET /MakePayment/ViewPayementRecipt?ApplicationId=<id>&IsOld=False&DistrictId=<any>&ServiceId=2239`.
  Paid: "व्यवहार क्रमांक : <transaction no.>" and "व्यवहार तारीख : dd/mm/yyyy"; unpaid: both empty.
  Without DistrictId the page is empty. It's the real receipt (fees, applicant, address): the app saves
  it as `receipt-<id>.pdf`.
- **Printed as it is, the pay slip takes three pages** (seen 1 Jan 2027): the site's heading, the receipt with a Print
  button over it and the site's footer below, and an empty page. It can also come in English ("Acknowledgement
  Details", Application ID, Tokan No, Transaction Date) instead of Marathi. The app prints and saves only the
  second page, as the site shows it, finding it by its words (`printOnePage`).
- The gazette Transaction History data (`/TransactionHist/GetData?SelectedValue=2239&IsOld=false&UserName=…`)
  still returns an error page for this account.

## Still to confirm

On the first real payment: the receipt link's address and what it returns (PDF or page), the words on
each payment-site step, and how soon the list shows the payment date.

## After payment: the registration and the published gazette (researched 16 Dec 2026)

**Published gazette (public, no login, no CAPTCHA).** `https://egazzete.mahaonline.gov.in/Forms/GazetteSearch.aspx`
(official spelling "egazzete"). ASP.NET WebForms page:
- `#CPH_ddldivision`: 1 CENTRAL SECTION, 2 KOKAN, 3 PUNE, 4 NASIK, 5 NAGPUR, 6 AMRAVATI, 7 AURANGABAD.
- `#CPH_ddlSection`: 6 = "Part two (Change In Name)".
- `#CPH_txtfromDate`, `#CPH_txtToDate` (DD/MM/YYYY); `#CPH_ddlGazetteType` 0 Ordinary; `#CPH_btnSearch`.
- Results grid `GridView2`: one issue per division per week, Thursday to Wednesday (e.g. 2026/12/10–2026/12/16),
  subject in Marathi; "View" is `__doPostBack('ctl00$CPH$GridView2$ctlNN$LinkButton1','')`, whose response is
  the PDF itself (`application/pdf`, no Content-Disposition).
- Central Section, 10–16 Dec 2026: 1,056 pages, 5.5 MB, < 1 s. PDF 1.7, linearized, has an `/Encrypt`
  dictionary (opens without a password: permission restrictions), a font on every page, only 3 images:
  born-digital text. Text extraction not yet confirmed (check with pdf.js in the app).
- Page 1: masthead "महाराष्ट्र शासन राजपत्र, भाग दोन—नाव, वय व धर्म बदलण्याच्या जाहिरातींचा विभाग", RNI
  MAHBIL/2009/31874, week, notice. Then a two-column grid per page: "OLD NAME WITH REGISTRATION No." (name,
  then `(M-26489302)`) | "NEW NAME AND ADDRESS". Some old names are in Devanagari: match on the registration
  number. Older issues show other prefixes by division (P- Pune, NR- Nagpur).

**Gazette site (after the Aaple Sarkar hand-off).** Menu: Transaction History, the three applications,
Sankirna, Appeal Form. No "Rajpatra Status" item. Transaction History's `GET /TransactionHist/GetData?
SelectedValue=2239&IsOld=false&UserName=…` still answers an error page for this account (a jqGrid; there is
also `GetOldData`). The site's public login page carries hidden SEO-spam links (gambling): never follow links
on it.

**Aaple Sarkar "Download Certificate"** (every row): `DownloadCertificate(appId, '2239')` →
`POST /en/Forms/CallCertificateAPI` form `ApplicationID`, `ServiceID` → JSON `{Status: "True", FileName,
FileContentsBase64, Message}`; otherwise an alert with Message. Not yet tried (all recent applications were
under scrutiny); try on one past scrutiny before relying on it, and watch that the session survives.

**DGPS manual (E-Gazette user manual):** once approved, the application gets a Registration Number; "Rajpatra
Status" finds it by Application ID or Registration Number and shows "View Gazette" once published.

**Next-day receipt: "Check Application Status"** (named by the owner, 16 Dec 2026):
`https://egazzete.mahaonline.gov.in/FORMS/CitizenApplicationStatus.aspx`, public, no login, no CAPTCHA seen.
ASP.NET WebForms: `#ddlServiceName` (2239 = Change In Name), `#txtApplicant` (the 22-digit Aaple Sarkar
application ID), `#txtRegistrationNumber`, `#btnSearch` (postback), `#Button1` Clear. No CAPTCHA.
Result (read 16 Dec 2026 for an application paid 12 Dec): grid `#grdShowDetails_Name` with columns
Registration Number | Old Name | New Name | Address | View, e.g. `M-265xxxxx`, then the line
"Your application approved by DGPS." This page, saved as PDF, is the owner's next-day receipt. The "View
Gazzets" link had an empty href (not yet published); expected to lead to the weekly issue once published.

**Printed by hand** (seen 1 Jan 2027 on one printed page): one A4 page, upright, with DGPS's banner, the filled-in search
form, the result row, the approval line and the MahaIT logo. Background colours off, nothing at the edges. The app makes the
same page (spec 0027) in a hidden window: it searches, then checks the application ID, the M- number, "approved by DGPS", the
pictures and that it's one page. Built against a stand-in page; still to be compared with the real one.

**Status answers** (read 16 Dec 2026 on the owner's applications; spec 0012):

| Case | `grdShowDetails_Name_lblRegistrationNo_0` | `lblStatusMessage` |
|---|---|---|
| Approved | `M-265xxxxx` | "Your application approved by DGPS." |
| In process | empty (grid present) | "Your application is in process" |
| No record (not paid) | absent | absent |
| Rejected | empty | "Your application is in rejected due to ‹reason›" |

Searches take about 1 s from an Indian connection. From Vercel (bom1) the page timed out twice: DGPS
appears to drop cloud servers, so the desktop app does these searches.

**Published or not, without downloading** (read 17 Dec 2026):
- The status search also works by registration number (`txtRegistrationNumber`, e.g. `M-26489296`).
- Not yet published: `grdShowDetails_Name_lnkBatchNo_0` ("View Gazzets") has an empty href and the
  `__VIEWSTATE` holds no batch.
- Published: the link becomes `__doPostBack('grdShowDetails_Name$ctl02$lnkBatchNo','')`, and the
  `__VIEWSTATE` (plain base64, readable strings) holds the link's `CommandArgument`, the **batch number** of
  the issue (e.g. `3389`), next to the registration number, names, address and "Mumbai City".
- Posting that link back (page's hidden fields + `__EVENTTARGET=grdShowDetails_Name$ctl02$lnkBatchNo`)
  answers the whole weekly issue: `application/pdf`, `attachment;filename=DisplayRajpatra.pdf`,
  5,535,883 bytes for the 10–16 Dec Central Section issue, headers in ~150 ms.
- So the issue can be fetched again at any time from the application ID alone; the page with the entry
  is only known after reading the PDF.
- Rejection seen 17 Dec: `lblStatusMessage` "Your application is in rejected due to Document not seen
  properly and readable." A rejected, paid application reopens on the gazette site in update mode
  (`IsUpdate=True`, same ApplicationId), names/address/location/reason editable. Resubmitting it does not
  work: see "After a DGPS rejection".

## After a DGPS rejection: file a new application (tested 21 to 29 Dec 2026)

**DGPS doesn't look at a rejected application again, even though the portal lets you update it.** Tested on one
application (ending 379050; paid 12 Dec, rejected for "Document not seen properly and readable"):

1. The gazette site opens it for editing (`IsUpdate=True`, same ID). Saved unchanged.
2. The next page is the first upload page (`/Document`), empty: the whole set has to be uploaded again. The first
   Upload was refused with "The width of the photograph should be 160 pixels" for a 160 x 210 photo; pressing Upload
   again with the same files worked.
3. The payment summary shows the fee (500.00 when seen) and Proceed To Payment, as for a new application.
4. The gateway answers "Payment has already made" with the first transaction (`PGREQ/ResendPayment.aspx`); Continue
   returns to the same pay slip. No second fee.
5. A week later DGPS had still not processed it. A new application for the same customer, filed after it, was.

So nothing on the portal says the update was pointless. After a rejection: a new application, a new ID, a new fee.

## Fee and rules from 1 Jan 2027

Government Resolution GPR-2026/Pra.Kra.56/Udyog-4, 24 Dec 2026:
https://gr.maharashtra.gov.in/gr/202612241839202452/mr

- Fee per advertisement: ₹700 general, ₹350 reserved, plus a service charge. ₹700 seen on the payment screen on
  2 Jan 2027. The app doesn't check the amount (spec 0028).
- For name changes it replaces the affidavit with a self-declaration and drops the signature specimen. Not yet
  known: whether the portal's form and upload page have changed, and whether DGPS still accepts affidavits.
