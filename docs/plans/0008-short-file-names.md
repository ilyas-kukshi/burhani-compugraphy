# Plan 0008: Short file names for documents

Implements [spec 0008](../specs/0008-short-file-names.md). Status: **approved** (2026-12-12).

## Approach in one paragraph

All of it is in `@bc/core`'s file-name reader (`documents/slots.ts`), which the desktop app already calls
for every linked folder. The names become two tables (group short forms; documents with their spellings
and the groups they belong to) instead of one list of long names. A name with a group, or a document that
belongs to one group, maps to one slot as today. Aadhaar and birth certificate without a group are
"flexible": they're placed after every other file, into the slots no other file filled. Everything after
that (pages, duplicates, preparing and uploading each slot) is unchanged, so one Aadhaar file in two
slots is simply prepared and uploaded twice.

## Where each piece lives

```
packages/core   documents/slots.ts
                  GROUP_NAMES   photo_proof: photo-proof, pp, id, id-proof; address_proof: …; legal: …; age_proof: …
                  DOCUMENTS     kind → spellings, groups (spec tables); long names included
                  parseFileName(name) → {kind:"file", slot, page?} | {kind:"flexible", document: "aadhaar"|"birth", page?}
                                  | ignored | unknown        (group alias tried longest first; a group that
                                                              doesn't hold the document = unknown)
                  readFileNames(names, {minor})              explicit files first; then Aadhaar →
                                  photo_proof:aadhaar / address_proof:aadhaar where that group is empty,
                                  else "isn't needed" problem; birth → legal:birth-certificate, and
                                  age_proof:birth-certificate for a minor with no other age proof
                documents/checks.ts   missing messages with short forms ("Add one named ap-aadhaar, ap-eb or ap-ration.")
apps/desktop    readFolder.ts   readFileNames(names, { minor: details.minor })
packages/ui     DocumentsPage   rename hint: "for example: photo, form, pp-aadhaar, ap-eb, aff, mc"
docs            features/gazette-name-change.md   the short-form tables
```

## Steps (tests first)

1. **core: slots.test.ts**: every spelling in the spec tables → its slot, in any case, with spaces or
   underscores, with page numbers; long names unchanged; `ap-pan`, `pp-eb`, `elevtric`, `pp` → unknown;
   Aadhaar alone / with `pp-pan` / with `pp-pan` and `ap-eb`; `aadhaar-1`, `aadhaar-2` in both slots;
   `bc` adult, `bc` minor, `bc` minor with `bonafide`, `age-bc`; `aff` + `affidavit` → duplicate.
   Then the tables and the reader.
2. **core: checks**: missing-document messages.
3. **desktop**: pass `minor`; a folder test with `aadhaar.jpg`, `aff.jpg`, `form.pdf`, `photo.jpg` prepares
   photo proof and address proof from the one Aadhaar, and is ready to submit.
4. **ui**: hint text; feature notes.
5. Full suite, boundaries, visual check of the folder view in the app, PR.

## Acceptance → tests

| Spec acceptance | Test |
|---|---|
| Every spelling fills the right slot | slots.test.ts table-driven |
| Aadhaar fills both / one / reported | slots.test.ts |
| `bc` adult, minor, `age-bc` | slots.test.ts |
| `ap-pan`, `elevtric` unknown | slots.test.ts |
| Long names unaffected | existing slots, prepare and folder tests, unchanged |
