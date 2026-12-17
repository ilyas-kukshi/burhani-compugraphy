import { DGPS_STATUS_URL, dgpsSearchForm, parseDgpsStatus, type DgpsAnswer } from "@bc/core";

/** Asks DGPS's public status page about one application (spec 0012). Throws when DGPS doesn't answer. */
export type DgpsClient = (applicationId: string) => Promise<DgpsAnswer>;

export class DgpsUnreachable extends Error {}

export interface DgpsClientOptions {
  timeoutMs?: number;
  /**
   * "session": the fetch keeps cookies itself (Electron's session.fetch, Chrome's network stack, which DGPS
   * answers like a browser). "manual": pass the page's cookie back by hand (plain fetch, tests).
   */
  cookies?: "session" | "manual";
}

/** The real page: load it (for its hidden fields and cookie), then search, as the page itself does. */
export function dgpsClient(fetchImpl: typeof fetch = fetch, { timeoutMs = 15_000, cookies = "manual" }: DgpsClientOptions = {}): DgpsClient {
  const credentials = cookies === "session" ? ("include" as const) : undefined;
  return async (applicationId) => {
    const get = await call(() => fetchImpl(DGPS_STATUS_URL, { signal: AbortSignal.timeout(timeoutMs), ...(credentials ? { credentials } : {}) }));
    const page = await get.text();
    let form: URLSearchParams;
    try {
      form = dgpsSearchForm(page, applicationId);
    } catch {
      throw new DgpsUnreachable("DGPS's status page didn't load properly.");
    }
    const cookie = cookies === "manual" ? (get.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ") : "";
    const post = await call(() =>
      fetchImpl(DGPS_STATUS_URL, {
        method: "POST",
        body: form,
        headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) },
        signal: AbortSignal.timeout(timeoutMs),
        ...(credentials ? { credentials } : {}),
      }),
    );
    return parseDgpsStatus(await post.text());
  };
}

async function call(f: () => Promise<Response>): Promise<Response> {
  let res: Response;
  try {
    res = await f();
  } catch (e) {
    throw new DgpsUnreachable(`DGPS didn't answer (${why(e)}).`);
  }
  if (!res.ok) throw new DgpsUnreachable(`DGPS answered with an error (${res.status}).`);
  return res;
}

/** A short technical reason, so "didn't answer" can be told apart: timeout, certificate, DNS, proxy… */
function why(e: unknown): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } };
  const reason = err?.cause?.code ?? (err?.name === "TimeoutError" ? "timed out" : (err?.message ?? String(e)));
  return reason.replace(/\s+/g, " ").slice(0, 80);
}
