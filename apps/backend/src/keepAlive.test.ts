import { afterEach, describe, expect, it, vi } from "vitest";
import { KEEP_ALIVE_MS, startKeepAlive } from "./keepAlive.js";

afterEach(() => vi.useRealTimers());

// AC 21
describe("keep-alive", () => {
  it("calls PUBLIC_URL/api/health every 12 minutes", async () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const fetchFn = async (url: string | URL | Request) => {
      calls.push(String(url));
      return new Response("{}", { status: 200 });
    };
    const stop = startKeepAlive("https://bc.onrender.com", { fetchFn: fetchFn as typeof fetch, log: { info() {}, warn() {} } as unknown as Console });
    expect(KEEP_ALIVE_MS).toBe(12 * 60 * 1000);
    await vi.advanceTimersByTimeAsync(KEEP_ALIVE_MS * 2);
    expect(calls).toEqual(["https://bc.onrender.com/api/health", "https://bc.onrender.com/api/health"]);
    stop();
  });
});
