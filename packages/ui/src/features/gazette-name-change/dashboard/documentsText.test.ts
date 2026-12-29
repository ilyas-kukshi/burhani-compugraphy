import { describe, expect, it } from "vitest";
import { checkedAtText, folderName } from "./documentsText";

// Spec 0021 AC 1
describe("folder name and time checked", () => {
  it("takes the last part of a Mac or Windows path", () => {
    expect(folderName("/Users/me/Customers/ASHA KALE")).toBe("ASHA KALE");
    expect(folderName("D:\\scanner\\ASHA KALE\\")).toBe("ASHA KALE");
    expect(folderName("D:\\")).toBe("D:");
  });
  it("says today, or the day", () => {
    const now = new Date(2026, 11, 25, 19, 0);
    expect(checkedAtText(new Date(2026, 11, 25, 18, 5).toISOString(), now)).toBe("today 18:05");
    expect(checkedAtText(new Date(2026, 11, 24, 9, 5).toISOString(), now)).toBe("24 Dec, 09:05");
  });
});
