import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { SummaryLinks } from "./summaryLinks.js";

const file = () => join(mkdtempSync(join(tmpdir(), "links-")), "payment-links.json");
const SUMMARY = "https://gazette.mahaonline.gov.in/MakePayment/Summary?str=ABC";

describe("payment summary links (spec 0006)", () => {
  it("keeps an application's payment-summary address across restarts", async () => {
    const f = file();
    new SummaryLinks(f).set("2651", SUMMARY);
    await vi.waitFor(() => expect(JSON.parse(readFileSync(f, "utf8"))).toEqual({ "2651": SUMMARY }));
    expect(new SummaryLinks(f).get("2651")).toBe(SUMMARY);
  });

  it("ignores addresses that aren't a payment summary", () => {
    const links = new SummaryLinks(file());
    links.set("2651", "https://gazette.mahaonline.gov.in/Document?str=ABC");
    expect(links.get("2651")).toBeUndefined();
  });

  it("starts empty when the file is unreadable", () => {
    const f = file();
    writeFileSync(f, "{not json");
    expect(new SummaryLinks(f).get("2651")).toBeUndefined();
  });
});
