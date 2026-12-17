import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DGPS_STATUS_URL, dgpsGazetteForm, dgpsSearchForm } from "@bc/core";

/**
 * Spec 0013: the weekly issue an application was printed in, straight from DGPS's status page (search, then
 * "View Gazzets"). Through Electron's session, like the DGPS check. Nothing is kept: the window makes the
 * pages and the issue is dropped.
 */
export function gazetteIssueFetcher(fetchImpl: typeof fetch, timeoutMs = 90_000) {
  const opts = { credentials: "include" as const };
  return async (applicationId: string): Promise<Uint8Array> => {
    if (!/^\d{10,30}$/.test(applicationId)) throw new Error("That isn't an application ID.");
    const page = await (await fetchImpl(DGPS_STATUS_URL, { ...opts, signal: AbortSignal.timeout(20_000) })).text();
    const result = await (
      await fetchImpl(DGPS_STATUS_URL, { ...opts, method: "POST", body: dgpsSearchForm(page, applicationId), headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(20_000) })
    ).text();
    const res = await fetchImpl(DGPS_STATUS_URL, {
      ...opts,
      method: "POST",
      body: dgpsGazetteForm(result, applicationId),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
    if (!res.ok || !isPdf) throw new Error("DGPS didn't send the gazette. Try again later.");
    return bytes;
  };
}

/** A file name the desktop app can save on Mac and Windows: letters, digits, spaces and . _ - only. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned || "Gazette pages"}.pdf`;
}

/** Saves the made PDFs into the chosen folder; returns the paths. */
export async function saveGazettePages(folder: string, files: { name: string; bytes: Uint8Array }[]): Promise<string[]> {
  await mkdir(folder, { recursive: true });
  const saved: string[] = [];
  for (const f of files) {
    const path = join(folder, safeFileName(f.name));
    await writeFile(path, f.bytes);
    saved.push(path);
  }
  return saved;
}
