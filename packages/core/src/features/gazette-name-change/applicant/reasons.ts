/**
 * The most common reasons for a change of name, offered as one-click entries beside the reason
 * field (spec 0002). Picking one fills the field; it can still be edited or typed freely.
 * Written as they print on the form: block letters, well inside the 100-character limit.
 */
export const COMMON_REASONS = [
  "CHANGE IN NAME",
  "CHANGE IN FIRST NAME",
  "CHANGE IN MIDDLE NAME",
  "CHANGE IN SURNAME",
  "DUE TO MARRIAGE",
  "SPELL CORRECTION IN FIRST NAME",
  "SPELL CORRECTION IN SECOND NAME",
  "SPELL CORRECTION IN FIRST NAME AND SECOND NAME",
  "SPELL CORRECTION IN SURNAME",
  "CHANGE IN RELIGION",
] as const;
