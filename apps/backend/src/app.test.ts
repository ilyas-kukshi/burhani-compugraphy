import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { memoryStore } from "./store/memory.js";
import { closeAll, fakeGoogle, listen, testConfig } from "./test/helpers.js";

afterAll(closeAll);

const start = async (over: Parameters<typeof testConfig>[0] = {}) => {
  const store = memoryStore();
  const url = await listen(createApp({ config: testConfig(over), store, verifyGoogle: fakeGoogle, now: () => "2026-12-11T10:00:00.000Z" }));
  return { url, store };
};

const signIn = (url: string, credential: string, mode?: string) =>
  fetch(`${url}/api/auth/google`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential, ...(mode ? { mode } : {}) }) });

describe("health and errors", () => {
  // AC 4
  it("answers /api/health without signing in", async () => {
    const { url } = await start();
    const r = await fetch(`${url}/api/health`);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ status: "ok" });
  });

  // AC 20
  it("answers unknown /api paths with 404 JSON", async () => {
    const { url } = await start();
    const r = await fetch(`${url}/api/nothing-here`);
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ error: { code: "not_found" } });
  });

  // AC 11
  it("accepts no files: anything but JSON is refused", async () => {
    const { url } = await start();
    const form = new FormData();
    form.append("file", new Blob(["%PDF-1.4"]), "scan.pdf");
    const r = await fetch(`${url}/api/gazette-name-change/applicants`, { method: "POST", body: form });
    expect(r.status).toBe(415);
    expect(await r.json()).toMatchObject({ error: { message: "Only JSON is accepted. Files are never uploaded." } });
  });
});

describe("signing in on the website (cookie)", () => {
  // AC 5, 6
  it("sets a 30-day, HTTP-only cookie that signs later requests in, and Sign out clears it", async () => {
    const { url } = await start();
    const r = await signIn(url, "owner@example.com|Ilyas");
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.token).toBeUndefined();
    const cookie = r.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^bc_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=2592000/);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Secure/); // http://localhost; Secure on https addresses

    const value = cookie.split(";")[0]!;
    expect((await fetch(`${url}/api/session`, { headers: { cookie: value } })).status).toBe(200);
    const out = await fetch(`${url}/api/auth/sign-out`, { method: "POST", headers: { cookie: value } });
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toMatch(/bc_session=;/);
  });

  it("marks the cookie Secure on an https address", async () => {
    const { url } = await start({ publicUrl: "https://bc.onrender.com" });
    expect((await signIn(url, "owner@example.com")).headers.get("set-cookie")).toMatch(/Secure/);
  });

  it("returns a token instead of a cookie for the desktop app", async () => {
    const { url } = await start();
    const r = await signIn(url, "owner@example.com", "token");
    expect((await r.json()).token).toEqual(expect.any(String));
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  // AC 5
  it("refuses a token Google doesn't accept", async () => {
    const { url } = await start();
    const r = await signIn(url, "invalid");
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ error: { code: "unauthenticated", message: "Google sign-in didn't work. Try again." } });
  });

  // AC 6
  it("refuses a forged or expired sign-in", async () => {
    const { url } = await start();
    const r = await fetch(`${url}/api/session`, { headers: { authorization: "Bearer not.a.token" } });
    expect(r.status).toBe(401);
  });
});

describe("serving the website (AC 20)", () => {
  it("serves the built website at every non-/api path, from one service", async () => {
    const dist = mkdtempSync(join(tmpdir(), "bc-web-"));
    writeFileSync(join(dist, "index.html"), "<!doctype html><title>Burhani Compugraphy</title>");
    writeFileSync(join(dist, "app.js"), "console.log(1)");
    const { url } = await start({ webDist: dist });
    expect(await (await fetch(`${url}/`)).text()).toContain("Burhani Compugraphy");
    expect(await (await fetch(`${url}/people`)).text()).toContain("Burhani Compugraphy");
    expect(await (await fetch(`${url}/app.js`)).text()).toBe("console.log(1)");
    expect((await fetch(`${url}/api/nope`)).status).toBe(404);
  });
});
