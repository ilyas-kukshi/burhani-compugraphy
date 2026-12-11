const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Name for a new batch run on `date` (local time): "Batch 11 Dec", then
 * "Batch 11 Dec (2)", "(3)"… for later runs that day, after the highest number already used.
 */
export function batchName(date: Date, existingNames: string[]): string {
  const base = `Batch ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  let highest = 0;
  for (const name of existingNames) {
    if (name === base) highest = Math.max(highest, 1);
    const match = name.startsWith(`${base} (`) ? /\((\d+)\)$/.exec(name) : null;
    if (match?.[1]) highest = Math.max(highest, Number(match[1]));
  }
  return highest === 0 ? base : `${base} (${highest + 1})`;
}
