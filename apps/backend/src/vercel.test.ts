import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { memoryStore } from "./store/memory.js";
import { fakeGoogle, testConfig } from "./test/helpers.js";
import { createHandler } from "./vercel.js";

const servers: Array<() => void> = [];
afterAll(() => servers.forEach((close) => close()));

async function serve(handler: ReturnType<typeof createHandler>) {
  const server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  servers.push(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("Vercel function", () => {
  it("serves the API, building the app once", async () => {
    let builds = 0;
    const url = await serve(
      createHandler(async () => {
        builds++;
        return createApp({ config: testConfig(), store: memoryStore(), verifyGoogle: fakeGoogle });
      }),
    );
    expect((await fetch(`${url}/api/health`)).status).toBe(200);
    expect((await fetch(`${url}/api/session`)).status).toBe(401);
    expect(builds).toBe(1);
  });

  it("answers 500 as JSON when it can't start, and tries again next time", async () => {
    let attempt = 0;
    const url = await serve(
      createHandler(async () => {
        attempt++;
        if (attempt === 1) throw new Error("database down");
        return createApp({ config: testConfig(), store: memoryStore(), verifyGoogle: fakeGoogle });
      }),
    );
    const first = await fetch(`${url}/api/health`);
    expect(first.status).toBe(500);
    expect(await first.json()).toMatchObject({ error: { code: "server_error" } });
    expect((await fetch(`${url}/api/health`)).status).toBe(200);
  });
});
