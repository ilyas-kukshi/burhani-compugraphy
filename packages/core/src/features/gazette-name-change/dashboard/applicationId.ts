/** Removes all whitespace, so "26517 41652" and "2651741652" compare equal. */
export function normalizeApplicationId(id: string): string {
  return id.replace(/\s+/g, "");
}

/**
 * The application ID as Aaple Sarkar shows it: digits, no spaces (spec 0014; the 5-5-5-rest grouping was only
 * a reading aid). "26517 41652 23960 0444521" → "2651741652239600444521"
 */
export function formatApplicationId(id: string): string {
  return normalizeApplicationId(id);
}
