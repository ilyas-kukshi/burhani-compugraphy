# Spec 0026: Several photo and address proofs; block only files for the same place

Status: **approved** (2026-12-31, all steps pre-approved by Ilyas after seeing the screen sketched)
Changes: spec 0004 (check 1), spec 0008 (where a plain Aadhaar goes), the documents page of specs 0004 and 0015.

## Why
Customers bring more than one proof. The app allowed one photo proof and one address proof and blocked the rest,
and left a plain Aadhaar out of a section that another file covered. That limit was the app's own: the portal's
upload page has a separate place for each document.

## Rules
- **Any number of photo proofs and address proofs**, all uploaded. At least one of each is still needed.
- **A plain Aadhaar (`adhr`) goes in both photo proof and address proof**, whatever else is there. If a file
  already takes one of the two Aadhaar places (`pp-adhr`), the plain one fills the other. If both are taken it's
  reported as not needed.
- **Blocked only when two files are for the same place**: `aff` + `affidavit`, `pp-dl` + `driving`. Numbered pages
  (`aff-1`, `aff-2`) are still one document. The message names the document: "Two files for the photo proof
  (driving licence): …".
- Still exactly one photo and one application form.
- Not changing: the birth certificate rule (spec 0008), and the wedding card (spec 0015), which is reported when
  the marriage certificate and affidavit places are both taken.

| Files | Uploaded as |
|---|---|
| `adhr`, `ap-electric` | photo proof: Aadhaar; address proof: Aadhaar, electricity bill |
| `pp-passport`, `pp-dl`, `ap-eb` | photo proof: passport, driving licence; address proof: electricity bill |
| `pp-adhr`, `adhr` | photo proof: `pp-adhr`; address proof: `adhr` |
| `pp-dl`, `driving` | blocked: two files for one place |

## Documents page
- Grouped by the portal's sections: Photo, Photo proof, Address proof, Age proof, Legal documents, Application form.
  One line for each place a file goes: the document, the file, its prepared size, View.
- A file used in more than one place says so: "also in Address proof".
- A problem is shown in its own section. Files with no place are listed under "Not uploaded".
- Above the list: "6 files go to 7 places on the portal."
- Confirmations and the optional signatures stay as they are, below.

## Applicants already in the app
The rules apply the next time a folder is read, so an applicant not yet submitted who has `adhr` with `pp-pan` or
`ap-eb` will have the Aadhaar uploaded in both sections. Submitted applications aren't touched unless changed.

## Not proven yet
Two proofs in one section have been tested only on the fake portal. Try one real application before a full batch.
