import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { JournalEntry } from "@bc/automation";
import type { JournalLine } from "@bc/contracts";

const KEEP_DAYS = 30;

/**
 * Every portal step of every applicant, with a screenshot when a step fails (spec 0005). Kept on this
 * computer only, for 30 days.
 */
export class Journal {
  constructor(private readonly root: string) {}

  async add(entry: JournalEntry): Promise<void> {
    await mkdir(this.root, { recursive: true });
    let shot: string | undefined;
    if (entry.screenshot) {
      shot = `${entry.applicantId}-${Date.parse(entry.at)}.png`;
      await writeFile(join(this.root, shot), entry.screenshot);
    }
    const line = { at: entry.at, step: entry.step, ...(entry.note ? { note: entry.note } : {}), ...(shot ? { shot } : {}) };
    await appendFile(join(this.root, `${safe(entry.applicantId)}.jsonl`), `${JSON.stringify(line)}\n`);
  }

  async read(applicantId: string): Promise<JournalLine[]> {
    const text = await readFile(join(this.root, `${safe(applicantId)}.jsonl`), "utf8").catch(() => "");
    const lines = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as JournalLine & { shot?: string });
    return Promise.all(
      lines.map(async ({ shot, ...line }) => {
        const png = shot ? await readFile(join(this.root, shot)).catch(() => undefined) : undefined;
        return png ? { ...line, screenshot: `data:image/png;base64,${png.toString("base64")}` } : line;
      }),
    );
  }

  /** Removes anything older than 30 days. */
  async prune(now = Date.now()): Promise<void> {
    const names = await readdir(this.root).catch(() => [] as string[]);
    for (const name of names) {
      const path = join(this.root, name);
      const info = await stat(path).catch(() => undefined);
      if (info && now - info.mtimeMs > KEEP_DAYS * 24 * 3600 * 1000) await rm(path, { force: true });
    }
  }
}

const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");
