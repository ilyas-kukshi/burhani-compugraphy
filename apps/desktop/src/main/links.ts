import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Which folder belongs to which applicant, on this computer only (spec 0004). Kept as a small JSON
 * file in the app's data folder; the server never sees the paths.
 */
export class LinkStore {
  private links: Record<string, string> | undefined;

  constructor(private readonly file: string) {}

  private async load(): Promise<Record<string, string>> {
    if (this.links) return this.links;
    try {
      const parsed = JSON.parse(await readFile(this.file, "utf8")) as unknown;
      this.links = parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
    } catch {
      this.links = {};
    }
    return this.links;
  }

  private async save() {
    await mkdir(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(this.links, null, 2));
    await rename(tmp, this.file); // never leave a half-written file
  }

  async get(applicantId: string): Promise<string | undefined> {
    return (await this.load())[applicantId];
  }

  async all(): Promise<Record<string, string>> {
    return { ...(await this.load()) };
  }

  async set(applicantId: string, folder: string): Promise<void> {
    (await this.load())[applicantId] = folder;
    await this.save();
  }

  async remove(applicantId: string): Promise<void> {
    delete (await this.load())[applicantId];
    await this.save();
  }
}
