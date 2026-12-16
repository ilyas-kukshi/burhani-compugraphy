# Spec 0012: DGPS decision after payment (Approved, or rejected with DGPS's message)

Status: **approved** (2026-12-16)
Workflow: spec → plan → build (tests first)
Changes: spec 0001 (dashboard tabs), spec 0006 (after Paid).

## Purpose

About a day after payment, DGPS approves or rejects each application. Today the operator looks this up
by hand on DGPS's public "Check Application Status" page and saves it as the receipt. The app should
check it every day by itself, show the decision and move the applicant on: approved applicants wait for
the gazette (a later spec), rejected ones need attention.

## The DGPS page (see `docs/portals/gazette-name-change.md`)

`https://egazzete.mahaonline.gov.in/FORMS/CitizenApplicationStatus.aspx`: public, no login, no CAPTCHA.
Choose "Change In Name" (2239), enter the 22-digit application ID, Search. An approved application shows a
row (Registration Number `M-…`, Old Name, New Name, Address) and "Your application approved by DGPS."
There is no direct link to a result: it appears only after the search.

Not yet seen (the build reads these on real applications before relying on them):
- a **rejected** application: where the reason is and how it's worded (the owner will give an ID);
- an application **not decided yet** (likely no row, or another message).

Anything the app can't recognise is never guessed: the applicant stays where it is, marked "Couldn't read
DGPS's answer".

## Daily check (runs with the app and website closed)

- A scheduled job on our server once a day, early morning (Vercel cron, around 7 am IST).
- It checks every applicant that is **Paid**, not yet decided and not archived (spec 0011).
- Only what's needed is stored: the decision, the registration number or DGPS's message, and when it was
  checked. No pages or files are saved.
- Gentle with DGPS: one search at a time with a short pause between them. If the site doesn't answer, the
  run stops and tries again the next day, and the Paid tab says "DGPS didn't answer at 7:05 am".
- The job is protected by a secret that only Vercel sends, so nobody else can trigger it.
- First build step: prove the site answers our server (Mumbai region). If it doesn't, the fallback is the
  desktop app checking when it opens; the rest of this spec stays the same.

**Build note (16 Dec 2026):** DGPS didn't answer our server (Mumbai region, two tries, 10 s timeouts), so
the fallback applies: the desktop app asks DGPS, soon after it opens and then once a day while it stays
open, and reports to the server. With no desktop app open anywhere, nothing is checked.

## Check status (on demand)

- A **Check status** button on the Paid tab (desktop app), for those who may check payments. It runs the
  same check right away.
- Result line: "3 approved, 1 rejected, 2 not decided yet." or "Couldn't reach DGPS. Try again later."
- The Paid tab shows when the last check ran: "DGPS status checked today, 7:12 am".

## What happens with each answer

| DGPS says | The app |
|---|---|
| Approved (`M-…`) | New stage **Approved**. The registration number is kept and shown on the row and the applicant page. |
| Rejected (a message) | **Needs fix**, reason "Rejected by DGPS: ‹message, word for word›", action "review". |
| Not decided yet | Stays **Paid**; the row shows "Not decided yet, checked 7:12 am". |
| Can't read it, or an error | Stays where it is; the row shows "Couldn't read DGPS's answer, checked 7:12 am". |

- **Approved** is a new tab after Paid. Approved applicants are read-only, like Paid ones. The gazette
  spec will move them on to **Published**.
- A decision is recorded once: approved and rejected applicants aren't checked again (a rejected one is
  checked again only after it's resubmitted, in a later spec).
- **After a rejection** the operator decides what to do. Whether the same application can be edited and
  resubmitted, or a new one must be filed, is still to be found out on the portal; for now the app shows
  the rejection and **View on DGPS**.

## View on DGPS

- On Paid, Approved and DGPS-rejected applicants (row and page): **View on DGPS**.
- Desktop app: opens a window on DGPS's page, chooses Change In Name, enters the application ID and
  searches, so the operator sees the official page and can print or save it.
- Web: opens DGPS's page in a new tab and copies the application ID: "Application ID copied. Choose
  Change In Name, paste and Search."

## Who

- Seeing decisions: whoever can see the applicant.
- Check status: `applicants.pay`, the same people who check payments.
- The daily job records itself as "DGPS check" in "last changed by".

## Not in this spec

- Finding the applicant in the weekly gazette and the gazette pages (next spec).
- Resubmitting after a rejection.
- Saving DGPS's page as a file.
