import { describe, expect, it } from "vitest";
import { buildReference, checkSignatures, boxOnScan } from "./check.js";
import { findFrame } from "./frame.js";
import { BOXES, PROBE, blankForm, faint, sign, speckle, transform } from "./testing.js";

const blank = blankForm();
const reference = buildReference(blank, BOXES);
const adult = ["old_name", "new_name"] as const;
const results = (scan: ReturnType<typeof blankForm>, boxes: Array<"old_name" | "new_name" | "guardian"> = [...adult]) =>
  Object.fromEntries(Object.entries(checkSignatures(scan, reference, boxes).boxes).map(([k, v]) => [k, v!.result]));

// Spec 0004 AC 8
describe("signature check", () => {
  it("finds the frame and its angle", () => {
    const f = findFrame(transform(blank, { degrees: 2 }))!;
    expect(Math.abs(f.angle - (2 * Math.PI) / 180)).toBeLessThan(0.003);
  });

  it("says empty for a blank form, despite the printed lines and dots", () => {
    expect(results(blank)).toEqual({ old_name: "empty", new_name: "empty" });
  });

  it("says signed where there's a signature, and empty where there isn't", () => {
    expect(results(sign(blank, "new_name"))).toEqual({ old_name: "empty", new_name: "signed" });
    expect(results(sign(sign(blank, "new_name"), "old_name"))).toEqual({ old_name: "signed", new_name: "signed" });
  });

  it("checks the guardian's box for minors", () => {
    const minor = sign(sign(sign(blank, "new_name"), "old_name"), "guardian");
    expect(results(minor, ["old_name", "new_name", "guardian"])).toEqual({ old_name: "signed", new_name: "signed", guardian: "signed" });
    expect(results(sign(sign(blank, "new_name"), "old_name"), ["guardian"])).toEqual({ guardian: "empty" });
  });

  it("still matches a scan turned 2°, shrunk, shifted and speckled", () => {
    const signedBoth = sign(sign(blank, "new_name"), "old_name");
    for (const t of [{ degrees: 2 }, { degrees: -1.5, scale: 0.8 }, { degrees: 1, scale: 1.25, dx: 30, dy: -20 }]) {
      expect(results(speckle(transform(signedBoth, t))), JSON.stringify(t)).toEqual({ old_name: "signed", new_name: "signed" });
      expect(results(speckle(transform(sign(blank, "old_name"), t))), JSON.stringify(t)).toEqual({ old_name: "signed", new_name: "empty" });
    }
  });

  it("never says signed for a faint scan or a page that isn't the form", () => {
    const faintScan = checkSignatures(faint(sign(sign(blank, "new_name"), "old_name")), reference, [...adult]);
    expect(faintScan.problem).toBe("faint");
    expect(Object.values(faintScan.boxes).every((b) => b!.result === "unclear")).toBe(true);

    // Another printed page: the same text, but no frame around it.
    const notAForm = { ...blank, data: Uint8Array.from(blank.data) };
    for (let y = 0; y < blank.height; y++) {
      for (let x = 0; x < blank.width; x++) {
        const onFrame = (Math.abs(x - 81) < 4 || Math.abs(x - 1121) < 4 || Math.abs(y - 131) < 4 || Math.abs(y - 1481) < 4) && x >= 76 && x <= 1126 && y >= 126 && y <= 1486;
        if (onFrame) notAForm.data[y * blank.width + x] = 245;
      }
    }
    const other = checkSignatures(notAForm, reference, [...adult]);
    expect(other.problem).toBe("no_form");

    const squashed = transform(blank, { scale: 1 });
    const wide = { width: squashed.width, height: Math.round(squashed.height * 0.6), data: squashed.data.slice(0, squashed.width * Math.round(squashed.height * 0.6)) };
    expect(checkSignatures(wide, reference, [...adult]).problem).toBeDefined();
  });

  it("says unclear for a very light mark, rather than guessing", () => {
    const light = sign(blank, "new_name");
    // Keep only every 12th ink pixel of the signature: a few specks.
    const sparse = { ...blank, data: Uint8Array.from(blank.data) };
    let n = 0;
    for (let i = 0; i < light.data.length; i++) if (light.data[i]! < 100 && blank.data[i]! > 200 && n++ % 12 === 0) sparse.data[i] = light.data[i]!;
    expect(results(sparse).new_name).not.toBe("signed");
  });

  it("gives the box's area on the scan, for showing it to the operator", () => {
    const area = boxOnScan(transform(blank, { degrees: 2 }), reference, "new_name")!;
    expect(area.width).toBeGreaterThan(500);
    expect(area.height).toBeGreaterThan(80);
  });
});

// Spec 0018: scans can be of the official layout or the redrawn one.
describe("signature check with two layouts", () => {
  const MOVED = 24;
  const movedBoxes = BOXES.map((b) => (b.box === "new_name" ? b : { ...b, y0: b.y0 + MOVED, y1: b.y1 + MOVED }));
  const redrawn = blankForm({ moved: MOVED });
  const references = [buildReference(blank, BOXES, PROBE), buildReference(redrawn, movedBoxes, PROBE)];
  const all = ["guardian", "old_name", "new_name"] as const;
  const check = (scan: ReturnType<typeof blankForm>) =>
    Object.fromEntries(Object.entries(checkSignatures(scan, references, [...all]).boxes).map(([k, v]) => [k, v!.result]));
  const allEmpty = { guardian: "empty", old_name: "empty", new_name: "empty" };

  it("never says signed for an unsigned form of either layout, straight or crooked", () => {
    for (const form of [blank, redrawn]) {
      expect(check(form)).toEqual(allEmpty);
      expect(check(speckle(transform(form, { degrees: 1.5, scale: 0.8 })))).toEqual(allEmpty);
    }
  });

  it("finds signatures in either layout", () => {
    expect(check(transform(sign(blank, "old_name"), { degrees: 1 }))).toEqual({ ...allEmpty, old_name: "signed" });
    expect(check(transform(sign(redrawn, "old_name", { boxes: movedBoxes }), { degrees: 1 }))).toEqual({ ...allEmpty, old_name: "signed" });
  });

  it("shows the box from the matching layout", () => {
    const a = boxOnScan(blank, references, "old_name")!;
    const b = boxOnScan(redrawn, references, "old_name")!;
    expect(b.y - a.y).toBeCloseTo(MOVED, -1);
  });
});
