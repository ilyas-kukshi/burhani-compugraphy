import { beforeAll, describe, expect, it } from "vitest";
import { makeDetails } from "../applicant/testing.js";
import { ADDRESS_BLOCK, baselineAt, CAP_HEIGHT, NAME_SLOTS, NEW_NAME_SLOT, REASON_AREA, type LineSlot, type WrapArea } from "./fields.js";
import { layoutForm, type Measure, type Placement } from "./layout.js";
import { createMeasure } from "./render.js";

let measure: Measure;
beforeAll(async () => {
  measure = await createMeasure();
});

const at = (placements: Placement[], field: string) => placements.filter((p) => p.field === field);
const one = (placements: Placement[], field: string) => {
  const found = at(placements, field);
  expect(found).toHaveLength(1);
  return found[0]!;
};

/** The placed text, at its size and horizontal scale, ends inside the slot. */
function expectInside(p: Placement, slot: { x: number; width: number }) {
  const width = measure(p.text, p.font, p.size) * p.scale;
  expect(p.x).toBeGreaterThanOrEqual(slot.x - 0.01);
  expect(p.x + width).toBeLessThanOrEqual(slot.x + slot.width + 0.01);
}

/** Each wrapped line starts where the area says, ends inside it, and sits on its row. */
function expectWrapped(lines: Placement[], area: WrapArea) {
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.length).toBeLessThanOrEqual(area.maxLines(lines[0]!.size));
  lines.forEach((line, i) => {
    expectInside(line, { x: area.xFor(i), width: area.widthFor(i) });
    expect(line.size).toBe(lines[0]!.size);
    expect(line.size).toBeGreaterThanOrEqual(area.minSize);
    expect(line.size).toBeLessThanOrEqual(area.maxSize);
    expect(line.y).toBe(area.baselineFor(i, line.size));
  });
}

function expectWithinLimits(p: Placement, slot: LineSlot) {
  expectInside(p, slot);
  expect(p.size).toBeGreaterThanOrEqual(slot.minSize);
  expect(p.size).toBeLessThanOrEqual(slot.maxSize);
  expect(p.scale).toBeGreaterThanOrEqual(slot.minScale);
  expect(p.scale).toBeLessThanOrEqual(1);
  // Centred slots sit the capitals in the middle of the box, whatever the size.
  expect(p.y).toBeCloseTo(slot.middle === undefined ? slot.y : baselineAt(p.x, slot.middle + (CAP_HEIGHT * p.size) / 2), 5);
}

// AC 6: each value inside its box; names shrink but not below the minimum; too-long names error;
// a 100-character address and a reason fit (the reason is tested at 500, well past its 100 limit).
describe("layoutForm: names", () => {
  it("places every name part in its box at full size when it fits", () => {
    const { placements, errors } = layoutForm(makeDetails(), measure);
    expect(errors).toEqual({});
    for (const who of ["oldName", "newName"] as const) {
      for (const part of ["first", "middle", "last"] as const) {
        const p = one(placements, `${who}.${part}`);
        expectWithinLimits(p, NAME_SLOTS[who][part]);
        expect(p.size).toBe(NAME_SLOTS[who][part].maxSize);
        expect(p.scale).toBe(1);
      }
    }
  });

  // Spec 0018
  it("prints names up to 14 pt in boxes about 20 pt tall", () => {
    const p = one(layoutForm(makeDetails(), measure).placements, "oldName.first");
    expect(p.size).toBe(14);
  });

  it("narrows, then shrinks, a long multi-word part to fit its box", () => {
    const { placements, errors } = layoutForm(makeDetails({ newName: { first: "MOHAMMED IQBAL ABDUL", last: "SHAIKH" } }), measure);
    expect(errors).toEqual({});
    const p = one(placements, "newName.first");
    expectWithinLimits(p, NAME_SLOTS.newName.first);
    expect(p.scale < 1 || p.size < NAME_SLOTS.newName.first.maxSize).toBe(true);
  });

  it("refuses a part that can't fit even at the minimum, naming the field", () => {
    const { errors } = layoutForm(makeDetails({ oldName: { first: "BALKRISHNA VITTHALRAO MAHADEO DATTATRAY PATIL", last: "SHARMA" } }), measure);
    expect(errors["oldName.first"]).toBe("Too long to fit the form's box.");
  });

  it("centres every name part in its box, old and new, first, middle and last", () => {
    const { placements } = layoutForm(makeDetails({ newName: { first: "SUNITA", middle: "ANIL", last: "PAWAR" } }), measure);
    for (const who of ["oldName", "newName"] as const) {
      for (const part of ["first", "middle", "last"] as const) {
        const found = at(placements, `${who}.${part}`);
        if (found.length === 0) continue;
        const p = found[0]!;
        const slot = NAME_SLOTS[who][part];
        const width = measure(p.text, p.font, p.size) * p.scale;
        expect(p.x + width / 2).toBeCloseTo(slot.x + slot.width / 2, 2);
      }
    }
  });

  it("keeps a narrowed or shrunk name centred in its box", () => {
    const { placements } = layoutForm(makeDetails({ newName: { first: "MOHAMMED IQBAL ABDUL", last: "SHAIKH" } }), measure);
    const p = one(placements, "newName.first");
    const slot = NAME_SLOTS.newName.first;
    const width = measure(p.text, p.font, p.size) * p.scale;
    expect(p.scale < 1 || p.size < slot.maxSize).toBe(true);
    expect(p.x + width / 2).toBeCloseTo(slot.x + slot.width / 2, 2);
  });

  it("leaves an empty middle name box empty", () => {
    const { placements } = layoutForm(makeDetails({ newName: { first: "SUNITA", last: "PAWAR" } }), measure);
    expect(at(placements, "newName.middle")).toEqual([]);
  });
});

describe("layoutForm: corresponding address", () => {
  const block = (placements: Placement[]) => at(placements, "address.block");
  const joined = (placements: Placement[]) => block(placements).map((l) => l.text).join(" ");

  it("prints the new name on its own line after New Name", () => {
    const { placements } = layoutForm(makeDetails(), measure);
    const p = one(placements, "address.newName");
    expect(p.text).toBe("RAVI KUMAR VERMA");
    expectWithinLimits(p, NEW_NAME_SLOT);
  });

  it("writes address, pincode and mobile as one block, starting on the Address row", () => {
    const { placements, errors } = layoutForm(makeDetails(), measure);
    expect(errors).toEqual({});
    expect(joined(placements)).toBe("FLAT 12, SAI KRUPA CHS, SECTOR 8, AIROLI, NAVI MUMBAI, PINCODE: 400708, MOBILE NO: 9876543210");
    expectWrapped(block(placements), ADDRESS_BLOCK);
    expect(block(placements)[0]!.size).toBe(ADDRESS_BLOCK.maxSize);
    expect(block(placements)[0]!.size).toBe(12);
  });

  // Spec 0018: bigger and further apart; the printed labels stay where they are.
  it("prints the new name at 12 pt and address lines 14 pt apart", () => {
    const address = "FLAT NO 1204, B WING, SAI KRUPA CO OP HSG SOCIETY, PLOT 23, SECTOR 8, AIROLI, NAVI MUMBAI THANE WEST";
    const { placements } = layoutForm(makeDetails({ address }), measure);
    const name = one(placements, "address.newName");
    const lines = block(placements);
    expect(name.size).toBe(12);
    expect(lines[0]!.size).toBe(12);
    expect(name.y - lines[0]!.y).toBeCloseTo(13.5, 5);
    lines.slice(1).forEach((l, i) => expect(lines[i]!.y - l.y).toBeCloseTo(14, 5));
  });

  it("lets a 100-character address run onto the next rows at full size, keeping pincode and mobile whole", () => {
    const address = "FLAT NO 1204, B WING, SAI KRUPA CO OP HSG SOCIETY, PLOT 23, SECTOR 8, AIROLI, NAVI MUMBAI THANE WEST";
    expect(address).toHaveLength(100);
    const { placements, errors } = layoutForm(makeDetails({ address }), measure);
    expect(errors).toEqual({});
    const lines = block(placements);
    expect(lines.length).toBeGreaterThan(1);
    expectWrapped(lines, ADDRESS_BLOCK);
    expect(lines[0]!.size).toBe(ADDRESS_BLOCK.maxSize);
    expect(lines.some((l) => l.text.includes("PINCODE: 400708"))).toBe(true);
    expect(lines.some((l) => l.text.includes("MOBILE NO: 9876543210"))).toBe(true);
  });

  it("breaks a word longer than a whole row instead of refusing it", () => {
    const address = "JOHN RESIDENCE, C" + "MUMBAISDNCSDJKNSDJKNCJSNJKNJSDKNCKSDNCJKSDNFKJSDSFJHSDJKHFJSDHJFHSDJKHFJKSDHJFHDJH";
    const { placements, errors } = layoutForm(makeDetails({ address }), measure);
    expect(errors).toEqual({});
    expectWrapped(block(placements), ADDRESS_BLOCK);
    const lines = block(placements);
    expect(lines[0]!.text).toMatch(/^JOHN RESIDENCE, CM/); // the long word starts on the first row, filling it
    expect(lines.map((l) => l.text).join("")).toContain("CMUMBAISDNCSDJKN");
  });

  it("leaves the block out when there is nothing to print", () => {
    const { placements } = layoutForm(makeDetails({ address: "", pincode: "", formMobile: "" }), measure);
    expect(block(placements)).toEqual([]);
  });
});

describe("layoutForm: reason", () => {
  const words = "THE APPLICANT HAS CHANGED HER SURNAME AFTER MARRIAGE AND WISHES TO USE THE NEW NAME FOR ALL PURPOSES ";
  const reason500 = words.repeat(6).slice(0, 500).trim();

  it("writes a short reason on the dotted line, from where the dots start", () => {
    const { placements } = layoutForm(makeDetails({ reason: "MARRIAGE" }), measure);
    const lines = at(placements, "reason");
    expect(lines).toHaveLength(1);
    expect(lines[0]!.x).toBe(194);
    expect(lines[0]!.size).toBe(12);
    expect(lines[0]!.font).toBe("bold");
    expectWrapped(lines, REASON_AREA);
  });

  // Spec 0024
  it("keeps a reason at the 100-character limit bold at 12 pt", () => {
    const reason = words.slice(0, 100).trim();
    const { placements, errors } = layoutForm(makeDetails({ reason }), measure);
    expect(errors).toEqual({});
    const lines = at(placements, "reason");
    expect(lines.every((l) => l.size === 12 && l.font === "bold")).toBe(true);
    expectWrapped(lines, REASON_AREA);
  });

  it("wraps a long reason within the area, above the signature space", () => {
    const { placements, errors } = layoutForm(makeDetails({ reason: reason500 }), measure);
    expect(errors).toEqual({});
    const lines = at(placements, "reason");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((l) => l.text).join(" ")).toBe(reason500.replace(/\s+/g, " "));
    expectWrapped(lines, REASON_AREA);
  });

  it("errors when a reason can't fit at the minimum size", () => {
    const { errors } = layoutForm(makeDetails({ reason: words.repeat(20) }), measure);
    expect(errors.reason).toBe("Too long to fit the form's reason area.");
  });
});

describe("layoutForm: the scan's slight turn", () => {
  it("raises each baseline a little further right, following the printed rows", () => {
    const { placements } = layoutForm(makeDetails(), measure);
    const first = one(placements, "newName.first");
    const last = one(placements, "newName.last");
    expect(last.y - first.y).toBeCloseTo(0.004 * (last.x - first.x), 5);
  });
});
