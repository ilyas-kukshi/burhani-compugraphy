# Plan 0017: Reason for change of name, with suggestions as you type

Spec: `docs/specs/0017-reason-suggestions.md` (approved 23 Dec 2026; merge waits for Ilyas). Tests first at each step.

## 1. The reasons and the matching (core `applicant/reasons.ts`)

- `REASONS`: the 221 reasons, built from name parts, causes and documents.
- `COMMON_REASONS` stays, for the empty field, with SECOND NAME now MIDDLE NAME.
- `suggestReasons(typed)`: whole-field texts, best first, never past `REASON_MAX`. No screen code.
- Tests: every reason is valid, letters and spaces only, listed once; the count; carrying on from listed and
  free text; parts, DUE TO and AS PER not repeated; other words; order; nothing for no match.

## 2. The field (ui `components/SuggestInput.tsx`)

- An input with a suggestion list (ARIA combobox): takes `suggest(text)`, knows nothing about reasons. Separate from
  `SearchSelect`, which only allows a choice from its list.
- Keys, highlight and end space as in the spec. The list itself never takes the focus (in the prototype, Tab
  landed on its scroll area instead of the next field).
- Tests: Tab, Enter, arrows, click, Esc, Shift+Tab, Tab after a fill, cursor in the middle, no matches.

## 3. The applicant page (ui `ApplicantPage.tsx`)

- `TextField` can show a `SuggestInput`; the reason uses it, keeping its label, counter and message.
- Remove the common-reason buttons, their styles, and `after` on `TextField` if nothing else uses it.
- Tests: acceptance 1, 2, 5 and 7; no list when read-only. Replace the one-click test.

## 4. Check and docs

- `npm run check`; then the real page in a browser, by keyboard and mouse, wide and narrow.
- Spec 0002's reason row points to spec 0017; spec and plan status.
- Pull request and CI. **Merge waits for Ilyas**: it releases a new desktop version. Then the project docs.
