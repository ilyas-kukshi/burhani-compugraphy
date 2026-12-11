const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Name for a new batch run on `date` (local time): "Batch 11 Dec", then
 * "Batch 11 Dec (2)", "(3)"… for later runs that day, after the highest number already used.
 */
export function batchName(date: Date, existingNames: string[]): string {
  return batchNameFor(date.getDate(), date.getMonth(), existingNames);
}

/** The same, for a given day of the month and month (0–11); the backend passes the day in India. */
export function batchNameFor(day: number, monthIndex: number, existingNames: string[]): string {
  const base = `Batch ${day} ${MONTHS[monthIndex]}`;
  let highest = 0;
  for (const name of existingNames) {
    if (name === base) highest = Math.max(highest, 1);
    const match = name.startsWith(`${base} (`) ? /\((\d+)\)$/.exec(name) : null;
    if (match?.[1]) highest = Math.max(highest, Number(match[1]));
  }
  return highest === 0 ? base : `${base} (${highest + 1})`;
}

/** Day of month and month (0–11) in India (UTC+5:30) for an ISO time: batches are named by the local day. */
export function indiaDayMonth(iso: string): { day: number; monthIndex: number } {
  const t = new Date(new Date(iso).getTime() + 330 * 60 * 1000);
  return { day: t.getUTCDate(), monthIndex: t.getUTCMonth() };
}
