import { findEntry, type Box, type TextBit } from "@bc/core";
import type { GazettePagesResult, GazetteRequest } from "@bc/ui";
import { PDFDocument, rgb } from "pdf-lib";
import type { DesktopBridge } from "../bridge";

/**
 * Spec 0013: gazette pages, made in the app's window (Chromium can draw; the issue PDF is locked against
 * changes, so its pages are redrawn as sharp images). Each issue is downloaded once for all the applicants
 * printed in it, then dropped.
 */

/** Render scale: 2.5 × 72 dpi = 180 dpi, sharp when printed. */
const SCALE = 2.5;

type Pdfjs = typeof import("pdfjs-dist");
let pdfjsLoaded: Promise<Pdfjs> | undefined;
function pdfjs(): Promise<Pdfjs> {
  pdfjsLoaded ??= (async () => {
    const lib = await import("pdfjs-dist");
    const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    lib.GlobalWorkerOptions.workerSrc = worker;
    return lib;
  })();
  return pdfjsLoaded;
}

type PdfDoc = Awaited<ReturnType<Pdfjs["getDocument"]>["promise"]>;
type PdfPage = Awaited<ReturnType<PdfDoc["getPage"]>>;

/** The page's text as positioned bits, top-left origin, in PDF points. */
export async function pageBits(page: PdfPage): Promise<TextBit[]> {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const bits: TextBit[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [, , , , e, f] = item.transform as number[];
    const h = item.height || Math.abs((item.transform as number[])[3]!);
    // PDF y is the baseline from the bottom; the bit's top is a height above it.
    const [x, yBase] = viewport.convertToViewportPoint(e!, f!);
    bits.push({ str: item.str, x: x!, y: yBase! - h, w: item.width, h });
  }
  return bits;
}

/** A page drawn as a JPEG, with its size in points. */
async function draw(page: PdfPage): Promise<{ jpeg: Uint8Array; width: number; height: number }> {
  const viewport = page.getViewport({ scale: SCALE });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't draw the page."))), "image/jpeg", 0.88));
  const size = page.getViewport({ scale: 1 });
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: size.width, height: size.height };
}

interface Found {
  request: GazetteRequest;
  first: Awaited<ReturnType<typeof draw>>;
  page: Awaited<ReturnType<typeof draw>>;
  box: Box;
}

/** Adds the two pages to a PDF: the issue's first page, then the entry's page with a red box. */
async function addPages(doc: PDFDocument, f: Found) {
  for (const [image, box] of [[f.first, undefined], [f.page, f.box]] as const) {
    const jpg = await doc.embedJpg(image.jpeg);
    const p = doc.addPage([image.width, image.height]);
    p.drawImage(jpg, { x: 0, y: 0, width: image.width, height: image.height });
    if (box) p.drawRectangle({ x: box.x, y: image.height - box.y - box.h, width: box.w, height: box.h, borderColor: rgb(0.85, 0.05, 0.05), borderWidth: 2 });
  }
}

/** Finds each applicant's entry in one issue and draws the pages. */
async function fromIssue(bytes: Uint8Array, requests: GazetteRequest[], problems: GazettePagesResult["problems"], progress: (m: string) => void): Promise<Found[]> {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
  try {
    const first = await draw(await pdf.getPage(1));
    const waiting = new Map(requests.map((r) => [r.registrationNumber, r]));
    const found: Found[] = [];
    for (let n = 1; n <= pdf.numPages && waiting.size; n++) {
      if (n % 50 === 0) progress(`Reading page ${n} of ${pdf.numPages}…`);
      const page = await pdf.getPage(n);
      const bits = await pageBits(page);
      const size = page.getViewport({ scale: 1 });
      for (const [reg, request] of [...waiting]) {
        const box = findEntry(bits, reg, size);
        if (!box) continue;
        waiting.delete(reg);
        found.push({ request, first, page: await draw(page), box });
      }
      page.cleanup();
    }
    for (const r of waiting.values()) problems.push({ name: r.name, registrationNumber: r.registrationNumber, reason: `${r.registrationNumber} isn't in this issue (batch ${r.batch}).` });
    return found;
  } finally {
    await pdf.destroy();
  }
}

const today = () => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date());

export async function makeGazettePages(bridge: DesktopBridge["portal"], requests: GazetteRequest[], progress: (message: string) => void): Promise<GazettePagesResult | undefined> {
  const folder = await bridge.gazetteChooseFolder();
  if (!folder) return undefined;
  const problems: GazettePagesResult["problems"] = [];
  const found: Found[] = [];
  const batches = new Map<string, GazetteRequest[]>();
  for (const r of requests) batches.set(r.batch, [...(batches.get(r.batch) ?? []), r]);
  let i = 0;
  for (const [batch, group] of batches) {
    i += 1;
    progress(`Downloading issue ${i} of ${batches.size} (batch ${batch})…`);
    let bytes: Uint8Array;
    try {
      bytes = await bridge.gazetteIssue(group[0]!.applicationId);
    } catch (e) {
      const reason = e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Couldn't download the issue.";
      for (const r of group) problems.push({ name: r.name, registrationNumber: r.registrationNumber, reason });
      continue;
    }
    progress(`Finding ${group.length} applicant${group.length === 1 ? "" : "s"} in batch ${batch}…`);
    found.push(...(await fromIssue(bytes, group, problems, progress)));
  }
  if (!found.length) return { folder, made: 0, madeIds: [], files: 0, problems };
  progress("Making the PDFs…");
  const order = new Map(requests.map((r, n) => [r.id, n]));
  found.sort((a, b) => order.get(a.request.id)! - order.get(b.request.id)!);
  const files: { name: string; bytes: Uint8Array }[] = [];
  const combined = await PDFDocument.create();
  for (const f of found) {
    const one = await PDFDocument.create();
    await addPages(one, f);
    files.push({ name: [f.request.serial, f.request.name, f.request.registrationNumber].filter(Boolean).join(" - "), bytes: await one.save() });
    await addPages(combined, f);
  }
  files.push({ name: `Gazette pages ${today()} (${found.length} applicant${found.length === 1 ? "" : "s"})`, bytes: await combined.save() });
  progress("Saving…");
  await bridge.gazetteSave(folder, files);
  return { folder, made: found.length, madeIds: found.map((f) => f.request.id), files: files.length, problems };
}
