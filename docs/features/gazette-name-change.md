# Feature spec: Gazette change of name (v1)

## Scope

- Only "Change in Name" (religion and DOB changes later).
- All applications are filed under the logged-in Aaple Sarkar account; its name and mobile are locked on the portal.
- Batches of 2–30 applicants.

## Fixed values (settings)

On the portal, applicant details always belong to the **account holder** (Burhani Compugraphy):
salutation **Mr.**, gender **Male**, fixed **email**, fixed **date of birth**, category **Open**, locked
mobile. This is the same for every applicant, including minors and any caste. Only the old/new names,
reason, address, pincode and district/taluka/village come from the applicant.

## Applicant details

Old name and new name (each: Name, Father's/Husband's name, Surname; multi-word values allowed),
reason for change, corresponding address (new name copied from above), pincode. District, taluka
and village are picked from the portal's own lists (below).

## Three ways an applicant comes in

1. **Typed in the app → form generated.** The app writes the details onto the official scanned form
   (`NameChangeAppFormEng.pdf`, image-only, no text layer) at fixed positions, in block letters.
   Text is measured and shrunk to a readable minimum, then wrapped; if it still doesn't fit, the form
   isn't generated and the field is flagged. Signature dates are left blank. The operator downloads,
   prints, the customer verifies and signs, and the signed scan is attached.
2. **Typed in the app, handwritten form.** Details typed from the agent's handwritten form; the
   signed handwritten scan is attached. The scan is never read for data.
3. **Folder with a typed, signed form (from agents).** The scan is OCR'd box by box using the fixed
   layout. Each box is shown cropped next to the extracted text for confirmation; low-confidence or
   handwritten-looking boxes reject the applicant to manual entry (scenario 2). Signatures are not read.
   A genuine Word/PDF file with a text layer is read directly.

Data source priority: typed-in details → typed form file → otherwise reject ("enter details manually").
If both typed-in details and a typed form exist and disagree, use typed-in and warn.

## District / taluka / village

Pincode → district/sub-district (India Post pincode directory, to be verified) → matched against the
portal's lists (handles spelling variants and renamed districts). Village matched from the address
against that taluka's list; an AI model may break ties but must choose from the list or answer
"unsure". One clear match → auto-filled (shown on review); ambiguous → operator picks from a
shortlist; no match → blocked. Confirmed choices are remembered per pincode + locality.

## Documents (local folder per applicant)

File names define the upload slot (spec 0004; short forms spec 0008). A name is an optional **group**,
then the **document**, spelled exactly as below (no typo guessing).

| Group | Accepted |
|---|---|
| Photo proof | `photo-proof`, `pp`, `id`, `id-proof` |
| Address proof | `address-proof`, `ap`, `addr`, `add`, `address` |
| Legal | `legal`, `lgl` (never needed) |
| Age proof (minor only) | `age-proof`, `age`, `agp` |

| Document | Accepted | Without a group |
|---|---|---|
| Aadhaar | `aadhaar`, `aadhar`, `adhaar`, `adhar`, `adhr`, `aadhr`, `adh`, `uid`, `uidai`, `aadhaar-card` | photo proof **and** address proof, beside any other proofs (spec 0026) |
| PAN | `pan`, `pan-card`, `pancard` | photo proof |
| Driving licence | `driving-licence`, `driving-license`, `driving`, `licence`, `license`, `dl` | photo proof |
| Election card | `election-card`, `election`, `voter`, `voter-id`, `voterid`, `epic`, `ec` | photo proof |
| Passport | `passport`, `ppt` | photo proof |
| Electricity bill | `electricity-bill`, `electricity`, `electric`, `elec`, `eb`, `ebill`, `light-bill`, `lightbill`, `bill`, `mseb`, `msedcl` | address proof |
| Ration card | `ration-card`, `ration`, `rc` | address proof |
| Affidavit | `affidavit`, `aff`, `affi`, `afdvt`, `affidavid`, `afidavit`, `affadavit` | legal |
| Marriage certificate | `marriage-certificate`, `marriage`, `mc`, `mrg` | legal |
| Leaving certificate | `leaving-certificate`, `leaving`, `slc`, `school-leaving`, `lc` | legal |
| Birth certificate | `birth-certificate`, `birth`, `bc`, `birth-cert` | legal; for a minor also age proof (`age-bc`: age proof only) |
| LC / bonafide | `lc-bonafide`, `bonafide`, `bona-fide` | age proof |
| Photo | `photo`, `pic`, `picture` (resized to 160×210, 5–20 KB) | photo |
| Application form | `application-form`, `form`, `app-form`, `appform`, `application` | signed application form scan |

Examples: `pp-adhr`, `ap-eb`, `aff`, `legal-aff`, `mc`, `form`, `photo`, `aadhaar` (both proofs).
Case-insensitive; spaces, hyphens and underscores are the same; `.jpg/.jpeg/.pdf`. Unknown names are
flagged, never guessed. Multi-page documents (`aff-1`, `aff-2`) are merged into one PDF ≤ 1 MB.
Wedding cards and death decrees go into the slot the operator names them for.

## Document rules (to be specified in spec 0004)

Rules derived from the applicant's details. A broken rule **raises a warning that the operator must
confirm**; it doesn't block, because the operator may know something the rule doesn't. Starting set:
- Applicant is a minor → a birth certificate is required (and the guardian's signature on the form).
- Middle name (father's/husband's name) changed → an affidavit is required.
More rules can be added the same way.

## Checks before submission (block unless noted)

- Required fields present; address ≤ 100 chars; pincode valid.
- Exactly one photo and application form; at least one photo proof and one address proof (several are fine, spec 0026).
- Files fixable to size/format; otherwise flagged.
- Signature areas on the application-form scan contain ink (old-name and new-name signatures);
  unclear scans flagged for a human.
- App-generated forms: printed text on the scan compared with typed details → warning on mismatch.

## Statuses

`Details entered → Form generated → Awaiting signed scan → Scan checked → Ready to submit →
Submitted (unpaid) → Needs fix → Approved → Paid → Receipt saved`, plus `Failed` with a reason.

## Batch run (desktop)

Operator logs in once (CAPTCHA). 3–4 tabs in parallel: fill → submit → upload → payment summary.
applicationId + districtId saved before anything else.

## Review, edit, pay

- Each card shows the site's own data and uploaded files (read back via the recovery route), next to
  the local record.
- **Edit**: in-app edit re-submits through the recovery route; documents replaced via
  `PressAttach.aspx`. "Open on site" fallback. Edited cards return to review.
- **Pay**: check status first (never open payment for an already-paid application), drive the gateway
  to the BillDesk UPI QR, operator scans, app detects the result and saves the receipt.
- "Pay all approved" queue with a running total.

## Open items

- Sample signed scans (each scenario) to tune OCR and the signature check.
- Payment success detection and receipt capture (needs one real payment to observe).
- Verify the pincode dataset's coverage and fields.

## Changing a submitted application (spec 0010)

Until it's paid, a Submitted application can be **Changed**: it goes back to Ready to submit (or
Preparing), marked "Update on portal", keeping its application ID. Edit its details or documents as
for any unsubmitted applicant; the next **Submit** reopens it on the portal, fills every field again,
replaces every document on the attached-documents page (JPG only there) and checks the payment
summary shows the same ID. **Cancel change** puts it back to Submitted while nothing was edited. If the
portal already shows it paid, the app records Paid and changes nothing.
