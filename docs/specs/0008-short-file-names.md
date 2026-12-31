# Spec 0008: Short file names for documents

Status: **approved** (2026-12-12)
Workflow: spec → plan → build (tests first)
Changes: spec 0004 (file names in a linked folder → upload slots). Nothing else changes.

## Purpose

At the counter, staff name scanned files quickly: `pp-adhr`, `ap-eb`, `aff`, `form`. Today the app knows
only the long names (`photo-proof-aadhaar`, `address-proof-electricity-bill`, `legal-affidavit`…) and
reports every other name as unknown. The app should accept the short forms people actually type.

## Decided (12 Dec 2026)

- **Exact names only**: no typo guessing. A name is accepted only if it's in the lists below.
- **Aadhaar on its own** (`aadhaar.jpg`) fills **both** photo proof and address proof (customers often
  bring only Aadhaar). If another file already fills one of them, Aadhaar fills only the other.
- **Birth certificate on its own** (`bc.jpg`) is the **legal** document, and also the **age proof** when the
  applicant is a minor. Named with the age group (`age-bc.jpg`), it's the age proof only.
- **`lc` is the leaving certificate** (legal document). The age proof "LC / bonafide" is written `bonafide`.
- The long names keep working.

## How a name is read (unchanged)

Any case; spaces, `-` and `_` are the same; `.jpg`, `.jpeg` or `.pdf`; `-<n>` at the end numbers the pages
(`aff-1`, `aff-2`, `pp adhr 1`). A name is: an optional **group**, then the **document**.

### Groups

| Group | Accepted |
|---|---|
| Photo proof | `photo-proof`, `pp`, `id`, `id-proof` |
| Address proof | `address-proof`, `ap`, `addr`, `add`, `address` |
| Legal | `legal`, `lgl` |
| Age proof | `age-proof`, `age`, `agp` |

### Documents

| Document | Accepted | Groups it belongs to |
|---|---|---|
| Aadhaar | `aadhaar`, `aadhar`, `adhaar`, `adhar`, `adhr`, `aadhr`, `adh`, `uid`, `uidai`, `aadhaar-card` | photo proof, address proof |
| PAN | `pan`, `pan-card`, `pancard` | photo proof |
| Driving licence | `driving-licence`, `driving-license`, `driving`, `licence`, `license`, `dl` | photo proof |
| Election card | `election-card`, `election`, `voter`, `voter-id`, `voterid`, `epic`, `ec` | photo proof |
| Passport | `passport`, `ppt` | photo proof |
| Electricity bill | `electricity-bill`, `electricity`, `electric`, `elec`, `eb`, `ebill`, `light-bill`, `lightbill`, `bill`, `mseb`, `msedcl` | address proof |
| Ration card | `ration-card`, `ration`, `rc` | address proof |
| Affidavit | `affidavit`, `aff`, `affi`, `afdvt`, `affidavid`, `afidavit`, `affadavit` | legal |
| Marriage certificate | `marriage-certificate`, `marriage`, `mc`, `mrg` | legal |
| Leaving certificate | `leaving-certificate`, `leaving`, `slc`, `school-leaving`, `lc` | legal |
| Birth certificate | `birth-certificate`, `birth`, `bc`, `birth-cert` | legal, age proof |
| LC / bonafide | `lc-bonafide`, `bonafide`, `bona-fide` | age proof |
| Photo | `photo`, `pic`, `picture` | (no group) |
| Application form | `application-form`, `form`, `app-form`, `appform`, `application` | (no group) |

### Which slot a name fills

- **With a group** (`pp-adhr`, `ap-eb`, `legal-aff`, `age-bc`): that group's slot for that document. A group
  that doesn't hold that document (`ap-pan`, `pp-eb`) is an unknown name.
- **Without a group**, where the document belongs to one group (`aff`, `mc`, `lc`, `pan`, `dl`, `eb`,
  `bonafide`, `photo`, `form`): that slot. So `legal-` is never needed.
- **Aadhaar without a group**: photo proof and address proof, except a slot another file already fills.
  If both are already filled, Aadhaar fills nothing and is reported: "aadhaar.jpg isn't needed: photo
  proof and address proof are already there. Remove it." (Changed 31 Dec 2026, spec 0026: it fills both, beside
  other proofs.)
- **Birth certificate without a group**: legal; for a minor, age proof too (unless another file fills age
  proof).
- Two files for the same slot, under any spelling (`aff.jpg` and `affidavit.jpg`), are reported as today:
  "Two files for the affidavit: aff.jpg, affidavit.jpg. Keep one."

## What the operator sees

- The folder view shows each file with the slot it went to (as today), so `ap-eb.jpg → address proof
  (electricity bill)` and `aadhaar.jpg → photo proof (Aadhaar), address proof (Aadhaar)`.
- An unknown name still says to rename it; the hint now gives short examples: "Name each file for its
  slot, for example: photo, form, pp-aadhaar, ap-eb, aff, mc."
- Missing-document messages use the short forms: "No address proof. Add one named ap-aadhaar, ap-eb or
  ap-ration."

## Not changing

What's uploaded to the portal, the checks (photo, signatures, required documents), the folder link, and
what's sent to the server (slot ids only, no file names).

## Acceptance

- Every spelling in the tables fills the right slot, with and without page numbers, in any case.
- `aadhaar.jpg` alone fills photo and address proof; with `pp-pan.jpg` it fills only address proof; with
  `pp-pan` and `ap-eb` it's reported as not needed.
- `bc.jpg` fills legal for an adult; legal and age proof for a minor; `age-bc.jpg` fills only age proof.
- `ap-pan.jpg` and `elevtric.jpg` are unknown names.
- An applicant already prepared with long names is unaffected.
- Feature notes (`docs/features/gazette-name-change.md`) list the short forms.
