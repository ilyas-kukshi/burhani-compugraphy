/** Spec 0014: the gazette service's serial numbers, "Gazz-128". */
export const SERIAL_PREFIX = "Gazz";

export function formatSerial(serial: number): string {
  return `${SERIAL_PREFIX}-${serial}`;
}

/** The Sr. No. a search means: "Gazz-128", "gazz128", "gazz 128" or "128"; otherwise undefined. */
export function serialFromQuery(query: string): number | undefined {
  const m = /^\s*(?:gazz)?[\s-]*(\d{1,7})\s*$/i.exec(query);
  return m ? Number(m[1]) : undefined;
}
