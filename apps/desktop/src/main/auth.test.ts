import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { signInThroughBrowser, TokenStore } from "./auth.js";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Plays the website in the browser: signed in there, it makes a code and sends the browser to the app. */
function fakeBrowser(website: MockApiClient, { tamperState = false } = {}) {
  return async (url: string) => {
    const params = new URLSearchParams(url.split("#/desktop-sign-in?")[1]);
    const code = await website.createDesktopCode(params.get("challenge")!);
    const state = tamperState ? "wrong" : params.get("state")!;
    await fetch(`http://127.0.0.1:${params.get("port")}/callback?code=${encodeURIComponent(code)}&state=${state}`);
  };
}

// Spec 0004 AC 9
describe("signing in through the browser", () => {
  it("opens the website, receives the code on this computer and signs the app in", async () => {
    const backend = new MockBackend();
    const website = new MockApiClient({ backend }); // signed in as the sample Owner
    const app = new MockApiClient({ backend, signedInAs: null });
    let opened = "";
    const session = await signInThroughBrowser({
      websiteUrl: "https://burhani-compugraphy.vercel.app/",
      openExternal: async (url) => {
        opened = url;
        await fakeBrowser(website)(url);
      },
      api: app,
    });
    expect(opened).toMatch(/^https:\/\/burhani-compugraphy\.vercel\.app\/#\/desktop-sign-in\?port=\d+&state=[\w-]+&challenge=[\w-]{43}$/);
    expect(session.person.name).toBe("Ilyas Kukshiwala");
    expect((await app.getSession()).person.name).toBe("Ilyas Kukshiwala");
  });

  it("refuses a callback with the wrong state", async () => {
    const backend = new MockBackend();
    const attempt = signInThroughBrowser({
      websiteUrl: "https://x.example",
      openExternal: fakeBrowser(new MockApiClient({ backend }), { tamperState: true }),
      api: new MockApiClient({ backend, signedInAs: null }),
      timeoutMs: 1500,
    });
    await expect(attempt).rejects.toThrow("Signing in took too long. Try again.");
  });
});

describe("keeping the sign-in", () => {
  // A stand-in for the computer's secure store.
  const box = { encrypt: (t: string) => Buffer.from(`enc:${Buffer.from(t).toString("base64")}`), decrypt: (b: Buffer) => Buffer.from(b.toString().slice(4), "base64").toString() };

  it("survives a restart, is stored encrypted, and Sign out removes it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bc-token-"));
    dirs.push(dir);
    const file = join(dir, "sign-in");
    await new TokenStore(file, box).save("secret-token");
    expect(readFileSync(file, "utf8")).not.toContain("secret-token");
    expect(await new TokenStore(file, box).load()).toBe("secret-token");
    await new TokenStore(file, box).save(undefined);
    expect(await new TokenStore(file, box).load()).toBeUndefined();
  });
});
