# Spec 0027: Approval pages, and the Approved tab by date

Status: **approved** (2027-01-01)
Workflow: spec → plan → build (tests first)
Changes: spec 0012 (Approved tab), spec 0013 (the Published row gets one more button). Other tabs don't change.

## Why

After DGPS approves an application, the operator opens its page on DGPS's "Check Application Status" site, prints it
and gives it to the customer, who then waits for the gazette. Today that is one applicant at a time. Applications are
approved in groups, so their pages should be made in one go.

## 1. The Approved tab, grouped by date

- A section for each day, newest first: "Approval seen 1 Jan". It's the day (India time) the app first saw the
  approval, already saved for each applicant. DGPS doesn't give its own approval date.
- The heading also shows how many applicants are in the section and how many aren't printed: "12 applicants · 3 left",
  or "all printed".
- Sections with someone left are open. Sections with all printed are closed; a click opens or closes any of them.
- If no date was saved, the applicant is in a last section, "Approval date not known".
- Rows, in Sr. No. order: Sr. No., old and new name, M- number, application ID, and "Printed 1 Jan" or "Not printed".
  View on DGPS, Archive and the "Not in the gazette 4 weeks after approval" message stay. Stage, Source and Updated
  are left out here.
- Applicants leave the tab when they are published, as now, printed or not.
- Search opens the sections with a match. The batch and source filters still apply. "All stages" stays a plain list.
- The website shows the same sections, without ticks and print buttons.

## 2. Making approval pages (desktop app only)

- **On a date's heading:** `Approval pages (3)` takes only those not printed yet. When all are printed it becomes
  `Print again (12)` and takes everyone in the section.
- **By ticking:** tick anyone, across dates, printed or not, then `Approval pages (n)`. The heading's tick takes the
  whole section.
- With a search or filter on, both take only the applicants shown.
- **In Published and History:** an **Approval page** button on each row, for someone published before it was printed.
- The app asks for a folder first and remembers the last one. Cancelling changes nothing.
- It opens each applicant's page on DGPS in the background, one at a time with a short pause, and shows "4 of 12".
- If DGPS stops answering, it stops, saves the pages it has, and lists the rest as not made.

## 3. The page

It looks like the page printed by hand today:

- DGPS's own page with Change In Name chosen, the application ID filled in and the result showing;
- A4, upright, one page per applicant, with no date or web address at the edges;
- background colours off, as in the browser's normal print. DGPS's banner and logos still show.

Before keeping a page, the app checks that it has this application ID, the M- number the app holds, and "approved by
DGPS", that its pictures have loaded, and that it's exactly one page. Otherwise that applicant is listed as a problem
and nothing is saved for them.

## 4. Files

| File | Where |
|---|---|
| One per applicant: `Gazz-51 - NEW NAME - M-26500001.pdf` | The chosen folder |
| One combined, in Sr. No. order: `Approval pages 1 Jan 2027 - 12 applicants.pdf` | The chosen folder |
| A copy per applicant: `approval-<application ID>.pdf` | The applicant's own folder, if it's linked on this computer |

- For one applicant alone, no combined file is made.
- If the applicant's folder isn't linked on this computer, or can't be found, only the copy is left out. The result says
  how many: "2 have no folder on this computer, so no copy was saved there."
- Making a page again replaces the app's own earlier copy in the applicant's folder, and no other file there.
- Making pages again never replaces an earlier combined file: the new one gets a number, like `… - 12 applicants 2.pdf`.
- If a PDF can't be saved because it's open in another program, that applicant is listed as not made; the others are saved.
- The app ignores `approval-…` files when it reads a folder, as it does receipts.
- The result: "Made approval pages for 12 applicants", with **Show files**, and anyone not made with the reason.

## 5. Remembering who is printed

- "Printed" means the PDF was made. The app doesn't know whether it was put on paper.
- The app saves the date and who made it, for each applicant whose PDF is in the chosen folder. Other computers see it.
  Printing again updates the date.
- After this update everyone in Approved starts as Not printed. **Mark as printed**, for ticked applicants, covers pages
  printed by hand. **Mark as not printed** undoes it. Both only change the mark.
- If the files were saved but the mark couldn't be: "The pages are saved, but the list couldn't be updated."

## Who

- Seeing the sections: whoever can see the applicants.
- Making pages and marking: the same people who can make and mark gazette pages.

## Not in this spec

- Sending pages to customers, or to the printer directly.
- Making pages by themselves when an approval is found.

## Acceptance

1. Approved is grouped by the day the approval was seen, newest first. A check at 11:55 pm and one at 12:05 am fall on
   different days, India time.
2. Of 12 in a day with 9 printed, the heading says 3 left and its button makes exactly those 3.
3. With all printed, the section is closed and its button prints all 12 again.
4. Ticked applicants from two dates come out in one combined PDF, in Sr. No. order.
5. Each PDF is one A4 page, and looks like the page printed by hand.
6. A page with the wrong M- number, no approval, or a picture missing isn't saved, and is listed with the reason.
7. DGPS stops answering after 5 of 12: 5 are saved and marked, 7 are listed.
8. A copy is in the linked folder, and that folder's documents are read as before. Without a folder, everything else
   still works.
9. Cancelling the folder window changes nothing.
10. An applicant in Published or History can have the approval page made from the row.
11. Mark as printed and Mark as not printed work, and another computer sees them after loading the list.
12. The website shows the sections without print buttons, and nothing goes off the side on a phone.

With Ilyas, on the real site: make the pages for one day's approvals, and compare one with the page printed by hand.
