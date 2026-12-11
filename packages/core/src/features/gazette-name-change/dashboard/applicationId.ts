/** Removes all whitespace, so "26517 41652" and "2651741652" compare equal. */
export function normalizeApplicationId(id: string): string {
  return id.replace(/\s+/g, "");
}

/**
 * Groups a portal application ID for reading: 5-5-5-rest.
 * "2651741652239600444521" → "26517 41652 23960 0444521"
 */
export function formatApplicationId(id: string): string {
  const digits = normalizeApplicationId(id);
  const groups: string[] = [];
  let rest = digits;
  while (groups.length < 3 && rest.length > 5) {
    groups.push(rest.slice(0, 5));
    rest = rest.slice(5);
  }
  if (rest) groups.push(rest);
  return groups.join(" ");
}
