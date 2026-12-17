import { describe, expect, it } from "vitest";
import { findEntry, type TextBit } from "./entry.js";

// Spec 0013. A synthetic page shaped like the real ones: two halves, old-name and new-name columns.
const page = { width: 600, height: 840 };
const t = (str: string, x: number, y: number, w = str.length * 5): TextBit => ({ str, x, y, w, h: 9 });
const bits: TextBit[] = [
  // header
  t("OLD NAME WITH", 30, 100), t("NEW NAME AND ADDRESS", 160, 100), t("OLD NAME WITH", 330, 100), t("NEW NAME AND ADDRESS", 460, 100),
  // left half, entry 1
  t("Tasneem Taheri", 30, 130), t("Ratlamwala", 30, 141), t("(M-26489296)", 30, 152),
  t("Tasneem Taher Ratlamwala", 160, 130), t("B-1101, 11th Flr, Plot 23,2", 160, 141), t("Dongri, Mumbai - 400009", 160, 152), t("Road, Dongri", 160, 163),
  // left half, entry 2
  t("Soni Shivshankar Nirmal", 30, 200), t("(M-26489297)", 30, 211),
  t("Sony Kiran Pardesi", 160, 200), t("Nav Maharashtra Nagar", 160, 211),
  // right half, entry 1: number split over two items
  t("Abidali Mansoori", 330, 130), t("(M-2648", 330, 141, 35), t("9301)", 366, 141, 25),
  t("Abid Ali Imam Ali Shaikh", 460, 130), t("Ground 2, Open Plot", 460, 141),
  // footer
  t("(1)", 295, 800),
];

describe("finding an entry on a gazette page", () => {
  it("boxes the old name, the number, the new name and the whole address", () => {
    const box = findEntry(bits, "M-26489296", page, 0)!;
    expect(box).toEqual({ x: 30, y: 130, w: 160 + "B-1101, 11th Flr, Plot 23,2".length * 5 - 30, h: 163 + 9 - 130 });
  });
  it("stops at the gap before the next entry", () => {
    const box = findEntry(bits, "M-26489297", page, 0)!;
    expect(box.y).toBe(200);
    expect(box.y + box.h).toBe(220);
  });
  it("finds a number split over several pieces, in the right half", () => {
    const box = findEntry(bits, "M-26489301", page, 0)!;
    expect(box.x).toBe(330);
    expect(box.x + box.w).toBe(460 + "Abid Ali Imam Ali Shaikh".length * 5);
    expect(box.y).toBe(130);
  });
  it("reads a number printed in Marathi digits", () => {
    const marathi = [...bits, t("पूजा बाबासाहेब", 30, 260), t("(M-२६४८९२९८)", 30, 271), t("पूजा माऊली", 160, 260), t("फ्लॅट नं. २०५", 160, 271)];
    expect(findEntry(marathi, "M-26489298", page, 0)).toMatchObject({ x: 30, y: 260 });
  });
  it("adds a margin, and says when the number isn't there", () => {
    expect(findEntry(bits, "M-26489296", page)!).toMatchObject({ x: 26, y: 126 });
    expect(findEntry(bits, "M-11111111", page)).toBeUndefined();
  });
});
