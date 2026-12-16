import { DGPS_STATUS_URL, dgpsSearchForm, parseDgpsStatus, type DgpsAnswer } from "@bc/core";

/** Asks DGPS's public status page about one application (spec 0012). Throws when DGPS doesn't answer. */
export type DgpsClient = (applicationId: string) => Promise<DgpsAnswer>;

export class DgpsUnreachable extends Error {}

/** The real page: load it (for its hidden fields and cookie), then search, as the page itself does. */
export function dgpsClient(fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): DgpsClient {
  return async (applicationId) => {
    const get = await call(() => fetchImpl(DGPS_STATUS_URL, { signal: AbortSignal.timeout(timeoutMs) }));
    const page = await get.text();
    let form: URLSearchParams;
    try {
      form = dgpsSearchForm(page, applicationId);
    } catch {
      throw new DgpsUnreachable("DGPS's status page didn't load properly.");
    }
    const cookie = (get.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
    const post = await call(() =>
      fetchImpl(DGPS_STATUS_URL, {
        method: "POST",
        body: form,
        headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) },
        signal: AbortSignal.timeout(timeoutMs),
      }),
    );
    return parseDgpsStatus(await post.text());
  };
}

async function call(f: () => Promise<Response>): Promise<Response> {
  let res: Response;
  try {
    res = await f();
  } catch {
    throw new DgpsUnreachable("DGPS didn't answer.");
  }
  if (!res.ok) throw new DgpsUnreachable(`DGPS answered with an error (${res.status}).`);
  return res;
}
