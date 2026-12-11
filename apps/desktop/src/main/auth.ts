import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Session } from "@bc/contracts";
import type { ApiClient } from "@bc/api-client";
import { newVerifier, pkceChallenge } from "@bc/core";

/**
 * Signing in from the desktop app (spec 0004): open the website in the person's browser; once they're
 * signed in there, the website sends a one-time code to a small server on this computer
 * (127.0.0.1 only), and the app trades it, with its PKCE verifier, for a 30-day sign-in.
 */
export interface BrowserSignInOptions {
  /** e.g. https://burhani-compugraphy.vercel.app */
  websiteUrl: string;
  /** Opens a URL in the person's normal browser (Electron's shell.openExternal). */
  openExternal: (url: string) => Promise<void> | void;
  api: Pick<ApiClient, "exchangeDesktopCode">;
  timeoutMs?: number;
}

const page = (title: string, text: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-content:center;min-height:90vh;margin:0;background:#f6f7f9;color:#1d2535;text-align:center}h1{font-size:22px;margin:0 0 8px}</style>
</head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;

export function signInThroughBrowser({ websiteUrl, openExternal, api, timeoutMs = 5 * 60 * 1000 }: BrowserSignInOptions): Promise<Session> {
  const verifier = newVerifier();
  const state = randomBytes(16).toString("base64url");
  return new Promise<Session>((resolvePromise, reject) => {
    let settled = false;
    let server: Server | undefined;
    const finish = (error: Error | undefined, session?: Session) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Let the browser receive its page before closing.
      setTimeout(() => server?.close(), 200);
      if (error) reject(error);
      else resolvePromise(session!);
    };
    const timer = setTimeout(() => finish(new Error("Signing in took too long. Try again.")), timeoutMs);

    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname !== "/callback") {
        res.writeHead(404).end();
        return;
      }
      const code = url.searchParams.get("code");
      if (url.searchParams.get("state") !== state || !code) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" }).end(page("That didn't work", "Go back to the app and sign in again."));
        return;
      }
      try {
        const session = await api.exchangeDesktopCode(code, verifier);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page("You're signed in", "You can close this tab and go back to the app."));
        finish(undefined, session);
      } catch (e) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" }).end(page("That didn't work", "Go back to the app and sign in again."));
        finish(e instanceof Error ? e : new Error(String(e)));
      }
    });

    server.listen(0, "127.0.0.1", async () => {
      const { port } = server!.address() as AddressInfo;
      const params = new URLSearchParams({ port: String(port), state, challenge: await pkceChallenge(verifier) });
      try {
        await openExternal(`${websiteUrl.replace(/\/+$/, "")}/#/desktop-sign-in?${params}`);
      } catch (e) {
        finish(e instanceof Error ? e : new Error(String(e)));
      }
    });
  });
}

/** Encrypts and decrypts with the computer's secure store (Electron's safeStorage). */
export interface SecretBox {
  encrypt(text: string): Buffer;
  decrypt(data: Buffer): string;
}

/** The 30-day sign-in token, encrypted on disk with the computer's Keychain / Credential Manager. */
export class TokenStore {
  constructor(
    private readonly file: string,
    private readonly box: SecretBox,
  ) {}

  async load(): Promise<string | undefined> {
    try {
      return this.box.decrypt(await readFile(this.file));
    } catch {
      return undefined;
    }
  }

  async save(token: string | undefined): Promise<void> {
    if (!token) {
      await rm(this.file, { force: true });
      return;
    }
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(this.file, this.box.encrypt(token), { mode: 0o600 });
  }
}
