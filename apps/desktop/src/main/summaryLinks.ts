import { existsSync, readFileSync } from "node:fs";
import { appendFile, writeFile } from "node:fs/promises";

/**
 * Where each application's payment summary was last seen (application ID → address), kept on this
 * computer only. Pay opens it directly; if it no longer works, Pay goes the long way and saves the new one.
 */
export class SummaryLinks {
  private links: Record<string, string>;

  constructor(private readonly file: string) {
    try {
      this.links = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, string>) : {};
    } catch {
      this.links = {};
    }
  }

  get(applicationId: string): string | undefined {
    return this.links[applicationId];
  }

  /** A line in payment-links.log beside the links file, to tell later why Pay went the way it did. */
  note(applicationId: string, line: string): void {
    const log = this.file.replace(/\.json$/, ".log");
    void appendFile(log, `${new Date().toISOString()} ${applicationId} ${line}\n`).catch(() => undefined);
  }

  set(applicationId: string, url: string): void {
    if (!url.includes("/MakePayment/Summary") || this.links[applicationId] === url) return;
    this.links[applicationId] = url;
    this.note(applicationId, `saved link ${url.replace(/\?.*$/, "")}`);
    void writeFile(this.file, JSON.stringify(this.links, null, 2)).catch((e) => console.error("Couldn't save the payment link:", e));
  }
}
