/**
 * A short, stable fingerprint of a value (spec 0004): a confirmation records the fingerprint of what it
 * was about, so changing that thing clears it. Two 32-bit FNV-1a hashes over stable JSON; no crypto
 * needed (this guards against mistakes, not attacks).
 */
const stable = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

const fnv = (text: string, seed: number) => {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
};

export function fingerprintOf(value: unknown): string {
  const text = stable(value);
  return fnv(text, 0x811c9dc5) + fnv(text, 0x050c5d1f);
}
