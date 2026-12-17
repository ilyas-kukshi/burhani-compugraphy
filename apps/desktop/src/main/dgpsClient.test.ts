import { describe, expect, it, vi } from "vitest";
import { DgpsUnreachable, dgpsClient } from "./dgpsClient.js";

// Spec 0012: load the page, then search with its hidden fields and cookie, as the page does.
const form = `<form><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc" /><input name="txtApplicant" type="text" id="txtApplicant" /></form>`;
const answer = `${form}<span id="grdShowDetails_Name_lblRegistrationNo_0">M-26516837</span><span id="lblStatusMessage">Your application approved by DGPS.</span>`;

describe("DGPS's status page", () => {
  it("searches with the page's fields and cookie", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      init?.method === "POST" ? new Response(answer) : new Response(form, { headers: { "set-cookie": "ASP.NET_SessionId=s1; path=/; HttpOnly" } }),
    );
    expect(await dgpsClient(fetchImpl as typeof fetch)("2651990000000000900001")).toEqual({ outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." });
    const [, init] = fetchImpl.mock.calls[1]!;
    expect(Object.fromEntries(init!.body as URLSearchParams)).toMatchObject({ __VIEWSTATE: "abc", ddlServiceName: "2239", txtApplicant: "2651990000000000900001", btnSearch: "Search" });
    expect((init!.headers as Record<string, string>).cookie).toBe("ASP.NET_SessionId=s1");
  });
  it("with the session's cookies, sends none by hand", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      init?.method === "POST" ? new Response(answer) : new Response(form, { headers: { "set-cookie": "ASP.NET_SessionId=s1" } }),
    );
    await dgpsClient(fetchImpl as typeof fetch, { cookies: "session" })("2651990000000000900001");
    for (const [, init] of fetchImpl.mock.calls) expect(init).toMatchObject({ credentials: "include" });
    expect((fetchImpl.mock.calls[1]![1]!.headers as Record<string, string>).cookie).toBeUndefined();
  });
  it("tells when DGPS doesn't answer, and why", async () => {
    await expect(dgpsClient((async () => { throw new TypeError("fetch failed", { cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" } }); }) as typeof fetch)("x")).rejects.toThrow("DGPS didn't answer (UNABLE_TO_VERIFY_LEAF_SIGNATURE).");
    await expect(dgpsClient((async () => { throw new Error("net::ERR_CERT_AUTHORITY_INVALID"); }) as typeof fetch)("x")).rejects.toThrow("DGPS didn't answer (net::ERR_CERT_AUTHORITY_INVALID).");
    await expect(dgpsClient((async () => { throw new TypeError("fetch failed"); }) as typeof fetch)("x")).rejects.toBeInstanceOf(DgpsUnreachable);
    await expect(dgpsClient((async () => new Response("down", { status: 503 })) as typeof fetch)("x")).rejects.toBeInstanceOf(DgpsUnreachable);
    await expect(dgpsClient((async () => new Response("<html>maintenance</html>")) as typeof fetch)("x")).rejects.toThrow(/didn't load/);
  });
});
