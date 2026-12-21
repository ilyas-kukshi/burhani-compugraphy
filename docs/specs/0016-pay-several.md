# Spec 0016: Pay several applications, one tab each; keep the page open after paying

Status: **approved** (2026-12-21)
Workflow: spec → plan → build (tests first)
Changes: spec 0006 (paying). Portal facts: `docs/portals/gazette-name-change.md`.

## Purpose

Applications are now submitted in batches, but they're paid one row at a time. Select several Submitted
applicants, press **Pay**, and get one tab per application in a single payment window, so you only switch
tabs and pay. After paying, the tab stays open, so you can print there and then.

As before, **you pay; the app never does.** It brings each payment up to the UPI QR and checks the result
on the portal. It never approves anything.

## Selecting and opening

- On the **Submitted** tab, rows can be ticked (as on Ready to submit and Published; one kind of selection
  at a time). The bar shows **Pay (N)**. Pay on a single row still works and opens the same window with one tab.
- **Pay (N)** first reads each application's pay slip (as Pay does now). Any already paid move to Paid and
  get no tab: "2 were already paid; moved to Paid."
- The **payment window** opens with a tab for each remaining applicant, in Sr. No. order:
  `Gazz-128 SANA KHAN`, with a status mark.

## Each tab

- **Ready**: the tab has opened that application's payment summary, checked it shows the same application
  ID and ₹500, and waits there. Opening the QR waits for you, because a QR expires after 5 minutes.
- **Switching to a tab** (or the first tab when the window opens) goes on from the summary to the UPI QR,
  as Pay does now, and shows "Scan the QR to pay ₹500 for SANA KHAN (application 2651…). It expires in 5
  minutes." with **I've paid**, **Show a new QR** and **Close tab**.
- If a gateway step isn't where expected, that tab stops there for you to finish by hand, as now.
- Each tab is checked on its own: when its page comes back to the portal, when you press **I've paid**, and
  every 20 seconds while its QR shows.
- **Paid**: the applicant moves to Paid and the receipt is saved in its folder, as now. **The tab stays
  open** on whatever page the portal showed after paying, marked **Paid ✓**, with:
  - **Print**: prints the page shown in the tab;
  - **Print receipt**: prints the official pay slip (the saved receipt);
  - **Close tab**.
- **Not paid yet** and errors: shown on that tab only (Check again, Try paying again). The other tabs
  carry on.

## The window

- Tabs can be closed one at a time. Closing a tab with a QR showing asks "Close without paying?"; nothing
  changes for that applicant.
- Closing the window closes all its tabs; applicants not yet paid stay Submitted. The app keeps checking
  them in the background, as now, so a payment made just before closing still lands.
- The window and the dashboard agree: a row being paid shows "Paying (tab open)".
- One payment window at a time. Pay from the dashboard while it's open adds tabs to it, without opening an
  applicant twice.
- Submitting waits while payment tabs are open (as it does for one payment now), and the other way round.

## Who

- Needs `applicants.pay`, desktop only (as now).

## Still to find out (first real run, with Ilyas)

- That several payments in progress at once under the same portal login don't disturb one another. Each
  gateway attempt is its own order, so they shouldn't; the first real run with two or three applications
  will confirm it. If they do clash, the window falls back to one QR at a time: the other tabs stay at
  Ready.
- What the page after a payment looks like, so Print gives a clean printout.

## Not in this spec

- One payment for several applications (the portal doesn't offer it).
- Paying from the website.
