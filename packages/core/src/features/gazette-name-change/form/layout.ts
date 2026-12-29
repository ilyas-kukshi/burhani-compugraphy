import type { ApplicantDetails } from "@bc/contracts";
import { normalizeDetails } from "../applicant/normalize.js";
import type { DetailField } from "../applicant/validate.js";
import { fullName } from "../dashboard/filter.js";
import { ADDRESS_BLOCK, baselineAt, CAP_HEIGHT, NAME_SLOTS, NEW_NAME_SLOT, REASON_AREA, type Font, type LineSlot, type WrapArea } from "./fields.js";

/** Width of `text` in points at `size`, at normal horizontal scale. */
export type Measure = (text: string, font: Font, size: number) => number;

export interface Placement {
  field: string;
  text: string;
  x: number;
  y: number;
  size: number;
  /** Horizontal scaling, 1 = normal width. */
  scale: number;
  font: Font;
}

export interface FormLayout {
  placements: Placement[];
  /** Fields that can't fit, keyed like the details' fields. */
  errors: Partial<Record<DetailField, string>>;
}

const SIZE_STEP = 0.5;
const round = (n: number) => Math.floor(n * 1000) / 1000;

/** Fits one line: narrow first (down to minScale), then shrink (down to minSize). Centred slots centre the text. */
function fitLine(text: string, slot: LineSlot, measure: Measure): Omit<Placement, "field"> | undefined {
  for (let size = slot.maxSize; size >= slot.minSize - 1e-9; size -= SIZE_STEP) {
    const natural = measure(text, slot.font, size);
    const scale = natural <= slot.width ? 1 : round(slot.width / natural);
    if (scale >= slot.minScale) {
      const x = slot.align === "center" ? slot.x + (slot.width - natural * scale) / 2 : slot.x;
      const y = slot.middle === undefined ? slot.y : baselineAt(x, slot.middle + (CAP_HEIGHT * size) / 2);
      return { text, x, y, size, scale, font: slot.font };
    }
  }
  return undefined;
}

/**
 * Greedy wrap of `chunks` (words, or phrases that must stay together) into lines no wider than the
 * area allows at `size`. A chunk wider than a whole line is broken between characters.
 * Returns undefined when it needs more lines than the area has.
 */
function wrap(chunks: string[], area: WrapArea, size: number, measure: Measure): string[] | undefined {
  const maxLines = area.maxLines(size);
  const lines: string[] = [];
  const fits = (text: string) => measure(text, area.font, size) <= area.widthFor(lines.length) + 1e-9;
  const finish = (line: string) => {
    lines.push(line);
    return lines.length < maxLines;
  };
  let current = "";
  for (const chunk of chunks) {
    const candidate = current ? `${current} ${chunk}` : chunk;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (fits(chunk)) {
      // Starts the next line.
      if (current && !finish(current)) return undefined;
      current = chunk;
      continue;
    }
    // Wider than a whole line: break it between characters, filling the current line first.
    let rest = chunk;
    let prefix = current ? `${current} ` : "";
    while (!fits(prefix + rest)) {
      let n = rest.length - 1;
      while (n > 0 && !fits(prefix + rest.slice(0, n))) n--;
      if (n === 0 && !prefix) return undefined; // not even one character fits a line
      if (!finish((prefix + rest.slice(0, n)).trimEnd())) return undefined;
      rest = rest.slice(n);
      prefix = "";
    }
    current = prefix + rest;
  }
  if (current) lines.push(current);
  return lines.length <= maxLines ? lines : undefined;
}

/** Wraps into the area at the largest size that fits, from maxSize down to minSize. */
function fitArea(field: string, chunks: string[], area: WrapArea, measure: Measure): Placement[] | undefined {
  for (let size = area.maxSize; size >= area.minSize - 1e-9; size -= SIZE_STEP) {
    const lines = wrap(chunks, area, size, measure);
    if (lines)
      return lines.map((text, i) => ({ field, text, x: area.xFor(i), y: area.baselineFor(i, size), size, scale: 1, font: area.font }));
  }
  return undefined;
}

/** Address, then pincode, then mobile, as one block. Labels keep the pincode and mobile readable once they flow off their rows. */
export function addressChunks(address: string, pincode: string, mobile: string): string[] {
  const words = address ? address.split(" ") : [];
  const extras = [pincode && `PINCODE: ${pincode}`, mobile && `MOBILE NO: ${mobile}`].filter(Boolean).map((e, i, all) => (i < all.length - 1 ? `${e},` : e));
  if (words.length && extras.length && !/[,.]$/.test(words[words.length - 1]!)) words[words.length - 1] += ",";
  return [...words, ...extras];
}

/**
 * Where every value goes on the official form, sized to fit (spec 0002, "The generated form").
 * Pure: the caller supplies `measure` (real font metrics in render.ts).
 */
export function layoutForm(input: ApplicantDetails, measure: Measure): FormLayout {
  const d = normalizeDetails(input);
  const placements: Placement[] = [];
  const errors: FormLayout["errors"] = {};

  for (const who of ["oldName", "newName"] as const) {
    for (const part of ["first", "middle", "last"] as const) {
      const text = d[who][part] ?? "";
      if (!text) continue;
      const fitted = fitLine(text, NAME_SLOTS[who][part], measure);
      if (fitted) placements.push({ field: `${who}.${part}`, ...fitted });
      else errors[`${who}.${part}`] = "Too long to fit the form's box.";
    }
  }

  if (d.reason) {
    const lines = fitArea("reason", d.reason.split(" "), REASON_AREA, measure);
    if (lines) placements.push(...lines);
    else errors.reason = "Too long to fit the form's reason area.";
  }

  const newName = fullName(d.newName);
  if (newName) {
    const fitted = fitLine(newName, NEW_NAME_SLOT, measure);
    if (fitted) placements.push({ field: "address.newName", ...fitted });
    else errors["newName.first"] ??= "Too long to fit the form.";
  }

  const chunks = addressChunks(d.address, d.pincode, d.formMobile);
  if (chunks.length) {
    const lines = fitArea("address.block", chunks, ADDRESS_BLOCK, measure);
    if (lines) placements.push(...lines);
    else errors.address = "Too long to fit the form's address area.";
  }

  return { placements, errors };
}
