import { describe, expect, it } from "vitest";
import { SLOT_KINDS, type SlotGroup, type SlotId } from "@bc/contracts";
import { categoryOf, REAL_RELATED, relatedOptionFor } from "./attach.js";

// Every slot against the Related Document lists read on the real attached-documents page (15 Dec 2026).
const SLOT_IDS = (Object.entries(SLOT_KINDS) as Array<[SlotGroup, readonly string[]]>).flatMap(([g, kinds]) => (kinds.length ? kinds.map((k) => `${g}:${k}`) : [g])) as SlotId[];

describe("related documents on the real page", () => {
  it("every slot takes exactly one option of its type", () => {
    for (const slot of SLOT_IDS) {
      expect(relatedOptionFor(slot, REAL_RELATED[categoryOf(slot)]!), slot).toHaveLength(1);
    }
  });

  it("names the expected option", () => {
    expect(relatedOptionFor("photo_proof:pan", REAL_RELATED[1]!)).toEqual(["PanCard"]);
    expect(relatedOptionFor("photo_proof:aadhaar", REAL_RELATED[1]!)).toEqual(["Adhar Card"]);
    expect(relatedOptionFor("photo_proof:driving-licence", REAL_RELATED[1]!)).toEqual(["Driving licence"]);
    expect(relatedOptionFor("age_proof:lc-bonafide", REAL_RELATED[4]!)).toEqual(["LC / Bonafide certificate"]);
    expect(relatedOptionFor("legal:leaving-certificate", REAL_RELATED[9]!)).toEqual(["Leaving Certificate"]);
    expect(relatedOptionFor("legal:birth-certificate", REAL_RELATED[9]!)).toEqual(["Birth Certificate"]);
    expect(relatedOptionFor("application_form", REAL_RELATED[10]!)).toEqual(["Downloaded Application Form"]);
    expect(relatedOptionFor("photo", ["Passport Size Photograph"])).toEqual(["Passport Size Photograph"]);
  });
});
