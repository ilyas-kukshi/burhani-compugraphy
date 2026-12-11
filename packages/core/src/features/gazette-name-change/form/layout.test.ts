import { beforeAll, describe, expect, it } from "vitest";
import { makeDetails } from "../applicant/testing.js";
import { ADDRESS_SLOTS, NAME_SLOTS, REASON_AREA, type LineSlot } from "./fields.js";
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

function expectWithinLimits(p: Placement, slot: LineSlot) {
  expectInside(p, slot);
  expect(p.size).toBeGreaterThanOrEqual(slot.minSize);
  expect(p.size).toBeLessThanOrEqual(slot.maxSize);
  expect(p.scale).toBeGreaterThanOrEqual(slot.minScale);
  expect(p.scale).toBeLessThanOrEqual(1);
  expect(p.y).toBe(slot.y);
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

  it("leaves an empty middle name box empty", () => {
    const { placements } = layoutForm(makeDetails({ newName: { first: "SUNITA", last: "PAWAR" } }), measure);
    expect(at(placements, "newName.middle")).toEqual([]);
  });
});

describe("layoutForm: corresponding address", () => {
  it("prints the new name, address, pincode and form mobile; leaves Tel. No blank", () => {
    const { placements } = layoutForm(makeDetails(), measure);
    expect(one(placements, "address.newName").text).toBe("RAVI KUMAR VERMA");
    expect(one(placements, "address.address").text).toBe("FLAT 12, SAI KRUPA CHS, SECTOR 8, AIROLI, NAVI MUMBAI");
    expect(one(placements, "address.pincode").text).toBe("400708");
    expect(one(placements, "address.mobile").text).toBe("9876543210");
    expect(placements.some((p) => p.field.startsWith("address.tel"))).toBe(false);
    for (const [field, slot] of Object.entries(ADDRESS_SLOTS)) expectWithinLimits(one(placements, `address.${field}`), slot);
  });

  it("fits a full 100-character address on its one line", () => {
    const address = "FLAT NO 1204, B WING, SAI KRUPA CO OP HSG SOCIETY, PLOT 23, SECTOR 8, AIROLI, NAVI MUMBAI THANE WEST";
    expect(address).toHaveLength(100);
    const { placements, errors } = layoutForm(makeDetails({ address }), measure);
    expect(errors).toEqual({});
    expectWithinLimits(one(placements, "address.address"), ADDRESS_SLOTS.address);
  });
});

describe("layoutForm: reason", () => {
  const words = "THE APPLICANT HAS CHANGED HER SURNAME AFTER MARRIAGE AND WISHES TO USE THE NEW NAME FOR ALL PURPOSES ";
  const reason500 = words.repeat(6).slice(0, 500).trim();

  it("puts a short reason on the label's line", () => {
    const { placements } = layoutForm(makeDetails({ reason: "MARRIAGE" }), measure);
    const lines = at(placements, "reason");
    expect(lines).toHaveLength(1);
    expect(lines[0]!.x).toBe(REASON_AREA.firstLine.x);
    expect(lines[0]!.y).toBe(REASON_AREA.toPdfY(REASON_AREA.firstBaselineFromTop));
  });

  it("wraps a 500-character reason within the area, above the signature space", () => {
    const { placements, errors } = layoutForm(makeDetails({ reason: reason500 }), measure);
    expect(errors).toEqual({});
    const lines = at(placements, "reason");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((l) => l.text).join(" ")).toBe(reason500.replace(/\s+/g, " "));
    lines.forEach((line, i) => {
      expectInside(line, i === 0 ? REASON_AREA.firstLine : REASON_AREA.otherLines);
      expect(line.y).toBeGreaterThanOrEqual(REASON_AREA.toPdfY(REASON_AREA.lastBaselineFromTop) - 0.01);
      expect(line.size).toBeGreaterThanOrEqual(REASON_AREA.minSize);
    });
  });

  it("errors when a reason can't fit at the minimum size", () => {
    const { errors } = layoutForm(makeDetails({ reason: words.repeat(20) }), measure);
    expect(errors.reason).toBe("Too long to fit the form's reason area.");
  });
});
