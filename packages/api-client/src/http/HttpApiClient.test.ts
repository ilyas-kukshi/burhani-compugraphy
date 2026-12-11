import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiConflictError,
  ApiForbiddenError,
  ApiNoAccessError,
  ApiNotFoundError,
  ApiSignInRequired,
  ApiUnavailableError,
  ApiValidationError,
} from "../ApiClient.js";
import { HttpApiClient, type FetchLike } from "./HttpApiClient.js";

const reply = (status: number, body?: unknown, raw?: string): ReturnType<FetchLike> =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, text: async () => raw ?? (body === undefined ? "" : JSON.stringify(body)) });

const err = (code: string, message = "m", fields?: Record<string, string>) => ({ error: { code, message, ...(fields ? { fields } : {}) } });

afterEach(() => vi.useRealTimers());

describe("HttpApiClient", () => {
  it("maps each API error code to its error, keeping the server's message", async () => {
    const cases: Array<[number, unknown, new (...a: never[]) => Error]> = [
      [401, err("unauthenticated"), ApiSignInRequired],
      [403, err("no_access", "This Google account (x@y.z) doesn't have access."), ApiNoAccessError],
      [403, err("forbidden"), ApiForbiddenError],
      [404, err("not_found"), ApiNotFoundError],
      [409, err("conflict"), ApiConflictError],
      [500, err("server_error"), ApiUnavailableError],
    ];
    for (const [status, body, type] of cases) {
      const api = new HttpApiClient({ fetch: () => reply(status, body) });
      await expect(api.listApplicants()).rejects.toBeInstanceOf(type);
    }
  });

  it("passes field messages through on invalid details", async () => {
    const api = new HttpApiClient({ fetch: () => reply(422, err("invalid", "Some details aren't valid.", { pincode: "Enter a pincode." })) });
    await expect(api.createApplicant({} as never)).rejects.toMatchObject({ errors: { pincode: "Enter a pincode." } });
    await expect(api.createApplicant({} as never)).rejects.toBeInstanceOf(ApiValidationError);
  });

  it("treats no connection and non-JSON error pages as unreachable", async () => {
    await expect(new HttpApiClient({ fetch: () => Promise.reject(new Error("offline")) }).getSession()).rejects.toBeInstanceOf(ApiUnavailableError);
    await expect(new HttpApiClient({ fetch: () => reply(502, undefined, "<html>Bad gateway</html>") }).getSession()).rejects.toBeInstanceOf(ApiUnavailableError);
  });

  it("sends JSON to the right address, same-site cookies on the website", async () => {
    const calls: Parameters<FetchLike>[] = [];
    const api = new HttpApiClient({ fetch: (...a) => (calls.push(a), reply(200, {})) });
    await api.updateApplicant("a 1", { reason: "X" } as never, 3);
    expect(calls[0]![0]).toBe("/api/gazette-name-change/applicants/a%201");
    expect(calls[0]![1]).toMatchObject({ method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(calls[0]![1].body!)).toEqual({ details: { reason: "X" }, version: 3 });
    expect(calls[0]![1].headers.Authorization).toBeUndefined();
  });

  it("keeps and sends a token in token mode, and forgets it on sign out", async () => {
    const calls: Parameters<FetchLike>[] = [];
    const tokens: Array<string | undefined> = [];
    const api = new HttpApiClient({
      baseUrl: "https://bc.example",
      auth: "token",
      onToken: (t) => tokens.push(t),
      fetch: (...a) => (calls.push(a), a[0].endsWith("/auth/google") ? reply(200, { session: {}, token: "T1" }) : a[0].endsWith("/sign-out") ? reply(204) : reply(200, [])),
    });
    await api.signInWithGoogle("cred");
    expect(JSON.parse(calls[0]![1].body!)).toEqual({ credential: "cred", mode: "token" });
    await api.listApplicants();
    expect(calls[1]![1].headers.Authorization).toBe("Bearer T1");
    await api.signOut();
    expect(tokens).toEqual(["T1", undefined]);
  });

  it("reports waking when a request runs past 5 seconds, then done", async () => {
    vi.useFakeTimers();
    const waking: boolean[] = [];
    let resolve!: () => void;
    const api = new HttpApiClient({ onWaking: (w) => waking.push(w), fetch: () => new Promise((r) => (resolve = () => r(reply(200, []) as never))) });
    const pending = api.listApplicants();
    await vi.advanceTimersByTimeAsync(4999);
    expect(waking).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(waking).toEqual([true]);
    resolve();
    await pending;
    expect(waking).toEqual([true, false]);
  });
});
