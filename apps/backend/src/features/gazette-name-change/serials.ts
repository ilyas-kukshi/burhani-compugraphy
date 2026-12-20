import type { Store } from "../../store/types.js";

const done = new WeakSet<Store>();

/**
 * Spec 0014: numbers the applicants that have no Sr. No. yet, oldest first (by when they were added), after
 * the highest number in use, and moves the counter past them. Deterministic, so two servers starting at once
 * give the same numbers; runs once per server, before listing or creating.
 */
export async function ensureSerials(store: Store): Promise<void> {
  if (done.has(store)) return;
  const all = await store.applicants.list();
  const missing = all
    .filter((a) => a.serial === undefined)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  if (missing.length) {
    const highest = Math.max(0, ...all.map((a) => a.serial ?? 0));
    await store.settings.raiseSerial(highest + missing.length);
    for (const [i, a] of missing.entries()) await store.applicants.setSerialIfMissing(a.id, highest + i + 1);
  }
  done.add(store);
}
