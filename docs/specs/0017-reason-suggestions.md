# Spec 0017: Reason for change of name, with suggestions as you type

Status: **waiting for approval** (2026-12-23)
Workflow: spec → plan → build (tests first)
Changes: spec 0002 (the one-click **Common reasons** under the reason field).

## What changes

The one-click reasons under the field go. Instead, a list drops down under **Reason for change of name**
while you type. A suggestion fills the field, and you carry on writing from there. Anything can still be
typed freely. The field stays required, English only and up to 100 characters.

## Using it

- **Typing** opens the list, best match first and highlighted. The part it would add is in bold.
- **Tab, Enter or a click** fills the field with the suggestion. The cursor stays in the field, after a space,
  ready for more. ↑ and ↓ highlight another; **Esc** hides the list.
- **After a fill nothing is highlighted**, so the next Tab goes to the next field. Tab fills again only once
  something more is typed. Shift+Tab always goes back.
- **A reason typed in full** isn't highlighted either: Tab moves on. The list still shows what could follow.
- **With the cursor in the middle** of the text nothing is highlighted, so a small correction is never overwritten.
- **An empty field**, when entered, shows today's common reasons with nothing highlighted.
- With nothing highlighted, Enter saves, as now.
- Nothing matches: no list. The space left after a fill is removed on leaving the field.
- Read-only applicants (spec 0009) get no list.

## What is suggested

Name parts are always written FIRST NAME, MIDDLE NAME and SURNAME. (Today's buttons say SECOND NAME in places.)
"Every combination" is: name; first; middle; surname; first and middle; first and surname; middle and
surname; all three.

| Group | Reasons |
|---|---|
| Spelling | SPELL CORRECTION IN every combination |
| Change | CHANGE IN every combination |
| Both | SPELL CORRECTION IN some parts AND CHANGE IN others (12) |
| Adding, removing | ADDITION OF / REMOVAL OF middle name, surname, middle name and surname, father name, husband name, mother name |
| Initials, order, spacing | FULL NAME IN PLACE OF INITIALS; INITIALS EXPANDED IN NAME; CHANGE IN ORDER OF NAME; FIRST NAME AND SURNAME INTERCHANGED; CORRECTION OF SPACING IN NAME |
| Cause | DUE TO marriage, divorce, remarriage, death of husband, adoption, change in religion, change in gender, numerology, astrology, personal reasons, family reasons. Alone, and after CHANGE IN every combination |
| On their own | CHANGE IN RELIGION; CHANGE IN GENDER; TAKING HUSBAND NAME AFTER MARRIAGE; KEEPING MAIDEN NAME AFTER MARRIAGE; RETURNING TO MAIDEN NAME AFTER DIVORCE |
| As per | SPELL CORRECTION IN every combination AS PER Aadhaar card, PAN card, passport, voter ID, driving licence, birth certificate, school leaving certificate, marriage certificate, all documents |

- That is 221 reasons. All are letters and spaces only, and at most 100 characters. All three parts are
  written FIRST NAME AND MIDDLE NAME AND SURNAME, without a comma: the portal refuses commas in names, and
  whether it takes them in the reason hasn't been tried.
- **Carrying on**, after any reason, including one typed freely: AND another part, AND CHANGE IN…, AND SPELL
  CORRECTION IN…, AND ADDITION OF / REMOVAL OF…, DUE TO…, AS PER…. Parts already mentioned aren't offered again,
  nor a second DUE TO or AS PER.
- A suggestion that would go past 100 characters isn't offered.

## Finding them

- First, reasons that begin with what's typed, and ways to carry on from it, short ones first. Then reasons that
  contain the typed words in any order.
- Other words find the same thing: last or family → surname; second, father or husband → middle; given → first;
  spelling or correction → spell; wedding or married → marriage; adhar → Aadhaar; add, remove, delete;
  license. The reason always prints in the standard wording.

## Who

Everyone who can enter details, on the website and the desktop app. The server, the printed form and the
portal steps don't change. Saved reasons stay exactly as they are.

## Not in this spec

- Learning new suggestions from what is typed, or editing the list in the app.
- Suggesting a reason from the old and new names.

## Acceptance

1. `change in f`, Tab → `CHANGE IN FIRST NAME `, cursor in the field. Then `and change in m`, Tab →
   `CHANGE IN FIRST NAME AND CHANGE IN MIDDLE NAME `. Tab → Address has the focus, the end space is gone.
2. `sp`, Tab, `and ch`, Tab, `due to ma`, Tab → SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME DUE TO MARRIAGE.
3. `last` offers SPELL CORRECTION IN SURNAME and CHANGE IN SURNAME.
4. `my own words and ch` offers MY OWN WORDS AND CHANGE IN FIRST NAME.
5. ↓ then Enter fills the second suggestion and doesn't save; a click fills; Esc then Tab leaves the text as typed.
6. Every reason in the list passes the field's own checks and is listed once.
7. The common-reason buttons are gone.
