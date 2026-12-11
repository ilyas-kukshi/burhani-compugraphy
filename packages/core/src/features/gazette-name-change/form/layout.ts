import type { ApplicantDetails } from "@bc/contracts";
import { normalizeDetails } from "../applicant/normalize.js";
import type { DetailField } from "../applicant/validate.js";
import { fullName } from "../dashboard/filter.js";
import { ADDRESS_SLOTS, NAME_SLOTS, REASON_AREA, type Font, type LineSlot } from "./fields.js";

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

/** Fits one line: narrow first (down to minScale), then shrink (down to minSize). */
function fitLine(text: string, slot: LineSlot, measure: Measure): Omit<Placement, "field"> | undefined {
  for (let size = slot.maxSize; size >= slot.minSize - 1e-9; size -= SIZE_STEP) {
    const natural = measure(text, slot.font, size);
    const scale = natural <= slot.width ? 1 : round(slot.width / natural);
    if (scale >= slot.minScale) return { text, x: slot.x, y: slot.y, size, scale, font: slot.font };
  }
  return undefined;
}

/** Greedy word wrap into the reason area; shrinks the size until every line fits. */
function fitReason(reason: string, measure: Measure): Placement[] | undefined {
  const area = REASON_AREA;
  const words = reason.split(" ");
  for (let size = area.maxSize; size >= area.minSize - 1e-9; size -= SIZE_STEP) {
    const leading = size * area.leading;
    const lines: Placement[] = [];
    let current = "";
    let ok = true;
    const widthFor = (i: number) => (i === 0 ? area.firstLine.width : area.otherLines.width);
    const flush = () => {
      const i = lines.length;
      const baseline = area.firstBaselineFromTop + i * leading;
      if (baseline > area.lastBaselineFromTop + 1e-9) return false;
      lines.push({
        field: "reason",
        text: current,
        x: i === 0 ? area.firstLine.x : area.otherLines.x,
        y: area.toPdfY(baseline),
        size,
        scale: 1,
        font: area.font,
      });
      return true;
    };
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate, area.font, size) <= widthFor(lines.length)) {
        current = candidate;
        continue;
      }
      if (!current || !flush()) {
        ok = false; // a single word wider than a line, or out of lines
        break;
      }
      current = word;
      if (measure(current, area.font, size) > widthFor(lines.length)) {
        ok = false;
        break;
      }
    }
    if (ok && current && flush()) return lines;
  }
  return undefined;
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
    const lines = fitReason(d.reason, measure);
    if (lines) placements.push(...lines);
    else errors.reason = "Too long to fit the form's reason area.";
  }

  const addressValues: Array<[keyof typeof ADDRESS_SLOTS, string, DetailField]> = [
    ["newName", fullName(d.newName), "newName.first"],
    ["address", d.address, "address"],
    ["pincode", d.pincode, "pincode"],
    ["mobile", d.formMobile, "formMobile"],
  ];
  for (const [slot, text, field] of addressValues) {
    if (!text) continue;
    const fitted = fitLine(text, ADDRESS_SLOTS[slot], measure);
    if (fitted) placements.push({ field: `address.${slot}`, ...fitted });
    else errors[field] ??= field === "address" ? "Too long to fit the form's address line." : "Too long to fit the form.";
  }

  return { placements, errors };
}
