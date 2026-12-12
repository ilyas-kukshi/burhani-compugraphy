import { exists, waitFor, type PortalPage } from "../../page.js";
import { paths, sel, SERVICE_ID, type PortalUrls } from "./portal.js";

/**
 * Is the portal ready to submit (spec 0005, "Logging in to Aaple Sarkar")? Decided by asking the portal:
 * - ready: the gazette change-of-name form opens (logged in, service opened);
 * - needs_service: logged in to Aaple Sarkar, but the service couldn't be opened automatically;
 * - logged_out: Aaple Sarkar shows no logged-in page;
 * - unreachable: the site didn't answer.
 */
export type PortalStatus = "ready" | "needs_service" | "logged_out" | "unreachable";

export async function portalStatus(page: PortalPage, urls: PortalUrls): Promise<PortalStatus> {
  try {
    if (await formOpens(page, urls)) return "ready";
    await page.goto(urls.aapleSarkar + paths.aapleHome);
    if (!(await exists(page, sel.aapleLoggedIn))) return "logged_out";
    return (await openService(page, urls)) ? "ready" : "needs_service";
  } catch {
    return "unreachable";
  }
}

async function formOpens(page: PortalPage, urls: PortalUrls): Promise<boolean> {
  await page.goto(urls.gazette + paths.form);
  return waitFor(page, sel.form, 3000);
}

/**
 * The hand-off from Aaple Sarkar to the gazette site for service 2239, done for the operator. The portal
 * answers CallService with the gazette address (a token that changes with each login); it's opened in
 * this same tab. Returns false if the answer has no gazette address (then the operator opens the
 * service in the portal window, and the app notices).
 */
export async function openService(page: PortalPage, urls: PortalUrls): Promise<boolean> {
  const answer = await page.evaluate<string | null>(
    `async ([path, service]) => {
      try {
        const body = new URLSearchParams({ ServiceId: service, ServiceID: service, ns: service });
        const r = await fetch(path, { method: "POST", body, credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" } });
        return r.ok ? await r.text() : null;
      } catch { return null; }
    }`,
    [paths.callService, SERVICE_ID],
  );
  const gazetteHost = new URL(urls.gazette).host;
  const found = answer?.match(/https?:\/\/[^\s"'<>\\]+/g)?.find((u) => new URL(u).host === gazetteHost);
  if (!found) return false;
  await page.goto(found.replace(/^http:/, urls.gazette.startsWith("https:") ? "https:" : "http:"));
  return formOpens(page, urls);
}
