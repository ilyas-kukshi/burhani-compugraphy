import type { FolderView, SignatureBox, SlotId } from "@bc/contracts";
import type { DesktopDocuments } from "./adapter";

/** A folder with everything in order (names as the operator would name them). */
export function completeView(applicantId: string, over: Partial<FolderView> = {}): FolderView {
  return {
    applicantId,
    folder: "/Users/ilyas/Customers/Anita Patil",
    found: true,
    slots: [
      { slot: "address_proof:electricity-bill", files: ["address-proof-electricity-bill.jpg"], prepared: { type: "jpg", bytes: 820_000, pages: 1, note: "801 KB (was 2.4 MB)" } },
      { slot: "application_form", files: ["application-form.pdf"], prepared: { type: "pdf", bytes: 410_000, pages: 1 } },
      { slot: "photo", files: ["photo.jpg"], prepared: { type: "jpg", bytes: 14_000, pages: 1, note: "160×210, 14 KB" } },
      { slot: "photo_proof:aadhaar", files: ["photo-proof-aadhaar.pdf"], prepared: { type: "pdf", bytes: 410_000, pages: 1 } },
    ],
    problems: [],
    signatures: { scan: "0123456789abcdef0123456789abcdef", boxes: { old_name: { result: "signed", ink: 0.02 }, new_name: { result: "signed", ink: 0.03 } } },
    readAt: "2026-12-12T10:00:00.000Z",
    ...over,
  };
}

/** Stands in for the desktop app's folder access, for tests and the website's previews. */
export function fakeDocuments(views: Record<string, FolderView | undefined> = {}, { linkTo }: { linkTo?: (id: string) => FolderView } = {}) {
  const listeners = new Set<(id: string) => void>();
  const calls: string[] = [];
  const adapter: DesktopDocuments & { calls: string[]; set(id: string, view: FolderView | undefined): void } = {
    calls,
    set(id, view) {
      views[id] = view;
      listeners.forEach((l) => l(id));
    },
    async view(id) {
      return views[id];
    },
    async link(id) {
      calls.push(`link:${id}`);
      if (!linkTo) return undefined;
      views[id] = linkTo(id);
      return views[id];
    },
    async openFolder(id) {
      calls.push(`open:${id}`);
    },
    async viewPrepared(id: string, slot: SlotId) {
      calls.push(`view:${id}:${slot}`);
    },
    async signatureImage(_id: string, box: SignatureBox) {
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="60"><text x="10" y="40">${box}</text></svg>`)}`;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async linkedFolders() {
      return Object.values(views).flatMap((v) => (v ? [{ applicantId: v.applicantId, folder: v.folder, checkedAt: v.readAt }] : []));
    },
  };
  return adapter;
}
