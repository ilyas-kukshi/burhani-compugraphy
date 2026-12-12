import { choose, exists, waitFor, type PortalPage } from "../../page.js";
import { paths, sel, SERVICE_ID, SUB_DEPARTMENT, type PortalUrls } from "./portal.js";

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

/**
 * The change-of-name form opens and the portal has filled the account holder's name on it. (Without the
 * full hand-off the form still opens, but empty, and the portal refuses it.)
 */
export async function formOpens(page: PortalPage, urls: PortalUrls): Promise<boolean> {
  await page.goto(urls.gazette + paths.form);
  if (!(await waitFor(page, sel.form, 3000))) return false;
  return page.evaluate<boolean>("(s) => Boolean(document.querySelector(s)?.value?.trim())", sel.accountName);
}

/**
 * The hand-off from Aaple Sarkar to the gazette site for service 2239, done the way the portal's own
 * department page does it (seen 12 Dec 2026): on the Industries, Energy and Labour Department's page,
 * choose DGPS, choose "Gazzette Part 2 for Change in Name", and send that page's own form (with its
 * one-time token) to CallService. The answer is the gazette address (a token that changes with each
 * login); it's opened in this same tab, then the gazette site's change-of-name page, which fills the
 * account holder's name and mobile on the form. Returns false if any step isn't there (then the operator
 * opens the service in the portal window, and the app notices).
 */
export async function openService(page: PortalPage, urls: PortalUrls): Promise<boolean> {
  await page.goto(urls.aapleSarkar + paths.aapleHome);
  if (!(await exists(page, sel.aapleLoggedIn))) return false;
  const department = await page.evaluate<string | null>(
    "() => [...document.querySelectorAll('a')].find((a) => /Industries, Energy and Labour/i.test(a.innerText))?.getAttribute('href') ?? null",
  );
  await page.goto(urls.aapleSarkar + (department ?? paths.department));
  if (!(await waitFor(page, sel.departmentList, 10_000))) return false;
  await choose(page, sel.departmentList, SUB_DEPARTMENT).catch(() => undefined);
  if (!(await waitFor(page, sel.serviceRadio(SERVICE_ID), 15_000))) return false;
  const answer = await page.evaluate<string | null>(
    `async ([radio, form, path]) => {
      try {
        document.querySelector(radio).checked = true;
        const body = new URLSearchParams(new FormData(document.querySelector(form)));
        const r = await fetch(path, {
          method: "POST",
          body,
          credentials: "include",
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
        });
        return r.ok ? await r.text() : null;
      } catch { return null; }
    }`,
    [sel.serviceRadio(SERVICE_ID), sel.departmentForm, paths.callService],
  );
  const gazetteHost = new URL(urls.gazette).host;
  const found = answer?.match(/https?:\/\/[^\s"'<>\\]+/g)?.find((u) => new URL(u).host === gazetteHost);
  if (!found) return false;
  await page.goto(found.replace(/^http:/, urls.gazette.startsWith("https:") ? "https:" : "http:"));
  return completeHandOff(page, urls);
}

/**
 * On any gazette page after the hand-off: opens the change-of-name page with the hand-off's str (that is
 * what fills the account holder's details), then checks the form is ready. Also used when the operator
 * opened the service themselves.
 */
export async function completeHandOff(page: PortalPage, urls: PortalUrls): Promise<boolean> {
  const str = await page.evaluate<string | null>(
    `() => {
      const fromUrl = new URL(location.href).searchParams.get("str");
      const link = [...document.querySelectorAll("a[href*='str=']")].map((a) => new URL(a.href).searchParams.get("str")).find(Boolean);
      return fromUrl || link || null;
    }`,
  );
  if (str) await page.goto(urls.gazette + paths.nameLanding(str));
  return formOpens(page, urls);
}
