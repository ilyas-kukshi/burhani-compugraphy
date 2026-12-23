import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Where the Link folder window starts for an applicant with no folder yet (spec 0019): the folder that
 * held the last one picked, on this computer only.
 */
export class LinkStart {
  constructor(private readonly file: string) {}

  async remember(picked: string): Promise<void> {
    try {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(this.file, dirname(picked));
    } catch {
      // Only a convenience: linking carries on without it.
    }
  }

  /** The remembered folder, or the nearest one above it that exists. */
  async get(): Promise<string | undefined> {
    let path = await readFile(this.file, "utf8").catch(() => "");
    while (path && path !== ".") {
      if (await stat(path).then((s) => s.isDirectory(), () => false)) return path;
      const above = dirname(path);
      if (above === path) break;
      path = above;
    }
    return undefined;
  }
}
