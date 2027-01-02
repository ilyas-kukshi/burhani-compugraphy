import { describe, expect, it } from "vitest";
import type { PortalPage } from "../../page.js";
import { showsSummary } from "./summary.js";

/** Spec 0028: the payment summary is recognised by its page and the application ID, never by the fee. */
const ID = "2651990000000000978808";
const SUMMARY = "https://portal.test/MakePayment/Summary?str=abc";
const pageWith = (url: string, text: string) => ({ url: async () => url, evaluate: async () => text }) as unknown as PortalPage;

describe("showsSummary (spec 0028)", () => {
  it.each(["500.00", "700.00", "350.00"])("accepts this application whatever the fee (%s)", async (fee) => {
    expect(await showsSummary(pageWith(SUMMARY, `ApplicationID ${ID} Department Fee ${fee}`), ID)).toBe(true);
  });

  it("refuses another application's summary, even with a fee of 500", async () => {
    expect(await showsSummary(pageWith(SUMMARY, "ApplicationID 2651990000000000111111 Department Fee 500.00"), ID)).toBe(false);
  });

  it("refuses a page that isn't the payment summary, even if it shows the ID", async () => {
    expect(await showsSummary(pageWith("https://portal.test/Document?str=abc", `ApplicationID ${ID} 500.00`), ID)).toBe(false);
  });
});
