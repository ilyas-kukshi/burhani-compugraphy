import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { gazetteIssueFetcher, safeFileName, saveGazettePages } from "./gazette.js";

// Spec 0013.
const form = `<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc" /><input name="txtApplicant" type="text" id="txtApplicant" />`;
// As DGPS writes it: quotes encoded as &#39;.
const published = `${form}<a id="grdShowDetails_Name_lnkBatchNo_0" href="javascript:__doPostBack(&#39;grdShowDetails_Name$ctl02$lnkBatchNo&#39;,&#39;&#39;)">View Gazzets</a>`;
const pdf = new TextEncoder().encode("%PDF-1.7 the issue");

describe("getting the issue from DGPS", () => {
  it("searches, then follows View Gazzets, and returns the PDF", async () => {
    const fetchImpl = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      const body = init?.body as URLSearchParams | undefined;
      if (!body) return new Response(form);
      if (body.get("btnSearch")) return new Response(published);
      return new Response(pdf, { headers: { "content-type": "application/pdf" } });
    });
    const bytes = await gazetteIssueFetcher(fetchImpl as typeof fetch)("2651990000000000900001");
    expect(new TextDecoder().decode(bytes)).toBe("%PDF-1.7 the issue");
    expect((fetchImpl.mock.calls[2]![1]!.body as URLSearchParams).get("__EVENTTARGET")).toBe("grdShowDetails_Name$ctl02$lnkBatchNo");
    for (const [, init] of fetchImpl.mock.calls) expect(init).toMatchObject({ credentials: "include" });
  });
  it("says so when it isn't published, or DGPS sends something else", async () => {
    const notYet = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => new Response(init?.body ? form : form));
    await expect(gazetteIssueFetcher(notYet as typeof fetch)("2651990000000000900001")).rejects.toThrow("This application isn't in the gazette yet.");
    const html = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      const body = init?.body as URLSearchParams | undefined;
      return new Response(!body ? form : body.get("btnSearch") ? published : "<html>error</html>");
    });
    await expect(gazetteIssueFetcher(html as typeof fetch)("2651990000000000900001")).rejects.toThrow("DGPS didn't send the gazette. Try again later.");
    await expect(gazetteIssueFetcher(html as typeof fetch)("../x")).rejects.toThrow("That isn't an application ID.");
  });
});

describe("saving the pages", () => {
  it("names files safely and saves them", async () => {
    expect(safeFileName("SANA KHAN - M-26489296")).toBe("SANA KHAN - M-26489296.pdf");
    expect(safeFileName("A/B: C?*")).toBe("A B C.pdf");
    const dir = await mkdtemp(join(tmpdir(), "gazette-"));
    const paths = await saveGazettePages(join(dir, "out"), [{ name: "SANA KHAN - M-26489296", bytes: pdf }]);
    expect(await readdir(join(dir, "out"))).toEqual(["SANA KHAN - M-26489296.pdf"]);
    expect(await readFile(paths[0]!, "utf8")).toBe("%PDF-1.7 the issue");
  });
});
