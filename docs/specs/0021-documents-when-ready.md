# Spec 0021: Document status after Ready to submit

Status: **draft**, waiting for approval
Workflow: spec → plan → build (tests first)
Changes: spec 0001 (dashboard rows), 0004 (documents), 0005 (Submit window). Desktop and web app.

## Why

Once an applicant reaches Ready to submit, its row no longer says anything about the documents, and the documents
page can't be opened. A changed file is checked again, but nothing shows it, and an applicant that falls back to
Preparing does so without a word.

## What changes

### 1. The row in Ready to submit

In the desktop app:

- "✓ 6 documents ready to upload". The number is what will be uploaded, so one Aadhaar file used for both proofs
  counts as two.
- Under it, the linked folder's name and when it was last checked: "ASHA KALE · checked today 18:05". Hovering
  shows the full path. The time moves on whenever a file in the folder changes and is checked again.
- Not linked on this computer: "Linked on another computer. Can't be submitted from this one", with **Link here**.

On the website: only the first line. Folder names and paths never leave the computer.

### 2. View documents

A **View documents** button opens the existing documents page. Desktop only.

- In Ready to submit, on every row whose folder is linked on this computer.
- In Preparing, on the Documents line, once everything there is in order (today it has no button then).

### 3. When a change breaks something

If a check of the folder moves an applicant out of Ready to submit:

- A message at the top of the dashboard: "Gazz-51 Asha Suresh Kale moved back to Preparing: No photo. Add photo.jpg."
  with **View documents** (desktop) and **Dismiss**. Several applicants are listed in one message.
- Its row in Preparing says "Moved back from Ready to submit", with the same reason.
- If the folder can't be found, the message says it moved to Needs fix, with **Link folder again** (desktop).
- Both stay until it's in order again, also if it happened while nobody was looking or was found when the app
  started. Dismiss hides the message until the app is next opened or the reason changes; the row keeps its note.
- Editing the details yourself gives no message.

### 4. The Submit window

- Each name shows the line from part 1: documents ready, folder name, last checked.
- An applicant whose folder isn't linked on this computer is marked, with **Link here** and **Leave out**. Submit
  stays off until each one is linked or left out.
- If an applicant stops being ready while the window is open, it's taken off the list and the window says so.
- The check just before each upload stays as it is.

## Not included

- Which file changed, or a history of changes.
- Stages after Ready to submit.
- What the checks look for, and when an applicant counts as ready: no change.

## Acceptance

1. A ready row in the desktop app shows the number of documents, folder name, full path on hover, and time checked.
2. Replacing a file with another good one keeps it in Ready to submit, and the time moves on.
3. View documents opens the documents page from Ready to submit, and from Preparing when the documents are in order.
4. Removing the photo moves it to Preparing, with the message and the row's note giving the reason. Putting it back
   returns it to Ready to submit and clears both.
5. The same when the photo was removed while the app was closed.
6. Renaming the folder gives the message with Needs fix and Link folder again.
7. Dismiss hides the message; the row's note stays.
8. A ready applicant linked elsewhere says so, on the row and in the Submit window, and Submit waits for Link here
   or Leave out.
9. An applicant that stops being ready while the Submit window is open is removed from it, with a line saying so.
10. The website shows the number of documents, and no folder name, path, View documents or Link here.
11. No folder name or path is sent to the server.
