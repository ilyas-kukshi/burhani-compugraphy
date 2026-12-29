import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ApiClient } from "@bc/api-client";
import type { FolderView, LinkedFolder, SignatureBox, SlotId } from "@bc/contracts";
import type { LinkStore } from "./links.js";
import { readApplicantFolder } from "./readFolder.js";
import { cropBox } from "./signatures.js";
import { watchFolder } from "./watch.js";

/**
 * Keeps every linked folder on this computer read, reported and watched (spec 0004). The main process
 * owns one of these; the screens reach it through the bridge.
 */
export class FolderKeeper {
  private views = new Map<string, FolderView>();
  private watchers = new Map<string, () => void>();
  private reading = new Map<string, Promise<FolderView | undefined>>();
  /** Asked for while a read was running: one more read after it, so no change is missed (spec 0021). */
  private queued = new Map<string, Promise<FolderView | undefined>>();
  /** When each folder was last read and the server had the result. */
  private checkedAt = new Map<string, string>();

  constructor(
    private readonly links: LinkStore,
    private readonly api: () => ApiClient | undefined,
    private readonly preparedRoot: string,
    private readonly notify: (applicantId: string) => void,
  ) {}

  /** Reads, reports and watches everything linked here (after start-up or signing in). */
  async start(): Promise<void> {
    for (const id of Object.keys(await this.links.all())) void this.refresh(id);
  }

  stop() {
    this.watchers.forEach((stop) => stop());
    this.watchers.clear();
  }

  async view(applicantId: string): Promise<FolderView | undefined> {
    return this.views.get(applicantId) ?? (await (this.reading.get(applicantId) ?? this.refresh(applicantId)));
  }

  /** Every folder linked on this computer, and when it was last checked (spec 0021). */
  async linked(): Promise<LinkedFolder[]> {
    return Object.entries(await this.links.all()).map(([applicantId, folder]) => {
      const checkedAt = this.checkedAt.get(applicantId);
      return { applicantId, folder, ...(checkedAt ? { checkedAt } : {}) };
    });
  }

  async link(applicantId: string, folder: string): Promise<FolderView | undefined> {
    await this.links.set(applicantId, folder);
    this.checkedAt.delete(applicantId);
    this.watchers.get(applicantId)?.();
    this.watchers.delete(applicantId);
    return this.refresh(applicantId);
  }

  async folderOf(applicantId: string) {
    return this.links.get(applicantId);
  }

  preparedPath(applicantId: string, slot: SlotId) {
    const view = this.views.get(applicantId);
    const prepared = view?.slots.find((s) => s.slot === slot)?.prepared;
    return prepared ? join(this.preparedRoot, applicantId, `${slot.replace(":", "-")}.${prepared.type}`) : undefined;
  }

  async signatureImage(applicantId: string, box: SignatureBox): Promise<string | undefined> {
    const folder = await this.links.get(applicantId);
    const form = this.views.get(applicantId)?.slots.find((s) => s.slot === "application_form");
    if (!folder || !form?.files[0]) return undefined;
    const png = await cropBox(form.files[0], new Uint8Array(await readFile(join(folder, form.files[0]))), box);
    return png ? `data:image/png;base64,${Buffer.from(png).toString("base64")}` : undefined;
  }

  /**
   * Reads the folder, reports to the server, and tells the screens. One read at a time per
   * applicant; asked for during a read, it reads again afterwards, as the files may have changed meanwhile. */
  refresh(applicantId: string): Promise<FolderView | undefined> {
    const running = this.reading.get(applicantId);
    if (running) {
      const waiting = this.queued.get(applicantId);
      if (waiting) return waiting;
      const next = running
        .catch(() => undefined)
        .then(() => {
          this.queued.delete(applicantId);
          return this.refresh(applicantId);
        });
      this.queued.set(applicantId, next);
      return next;
    }
    const work = this.read(applicantId).finally(() => this.reading.delete(applicantId));
    this.reading.set(applicantId, work);
    return work;
  }

  private async read(applicantId: string): Promise<FolderView | undefined> {
    const folder = await this.links.get(applicantId);
    const api = this.api();
    if (!folder || !api) return undefined;
    const applicant = await api.getApplicant(applicantId).catch(() => undefined);
    if (!applicant || applicant.archived) return undefined; // spec 0011: archived ones are read-only
    const { view, report } = await readApplicantFolder({ applicantId, folder, details: applicant.details, preparedRoot: this.preparedRoot });
    this.views.set(applicantId, view);
    if (!this.watchers.has(applicantId)) this.watchers.set(applicantId, watchFolder(folder, () => void this.refresh(applicantId)));
    await api.reportDocuments(applicantId, report).then(
      () => this.checkedAt.set(applicantId, view.readAt),
      (e: unknown) => console.warn("Couldn't report documents:", e),
    );
    this.notify(applicantId);
    return view;
  }
}
