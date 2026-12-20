# Plan 0014: Sr. No. and tap-to-copy numbers

Implements [spec 0014](../specs/0014-serial-and-copy.md). Status: **approved** (2026-12-20, pre-approved by the owner).

```
contracts  ApplicantSummary.serial?: number (absent only until the one-time numbering has run)
core       serial.ts  formatSerial(128) → "Gazz-128"; serialFromQuery("gazz 128") → 128
           filter.ts  search matches Sr. No. and registration number too
           formatApplicationId → digits without spaces
backend    store: settings.nextSerial() (atomic counter "serial_gazz"), settings.raiseSerial(n),
           applicants.setSerialIfMissing(id, n)
           serials.ts ensureSerials(store): numbers existing applicants oldest first, once; run before
           listing and creating; deterministic, so two servers starting together agree
           create: serial = nextSerial()
api-client sample client numbers its applicants the same way
ui         CopyNumber (tap to copy, "Copied", keyboard, doesn't open the row); Sr. No. column; Sr. No. on
           the applicant page, archived list, Submit dialog; gazette file names start with it
```

Steps: core + backend + clients (contract suite), UI, full check, PR, merge.
