import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { rm } from "node:fs/promises";

/** sha512 of a file, base64 (as electron-builder writes it). */
export function sha512(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha512");
    createReadStream(path)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("base64")));
  });
}

/** True when the file matches; otherwise the file is deleted (spec 0007 AC 2). */
export async function keepIfMatches(path: string, expected: string): Promise<boolean> {
  if ((await sha512(path).catch(() => "")) === expected) return true;
  await rm(path, { force: true });
  return false;
}
