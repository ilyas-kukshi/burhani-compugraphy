import type { DgpsDecision } from "@bc/contracts";

/**
 * DGPS's public "Check Application Status" page (spec 0012). Pure: reading the page's answer and building
 * the search the page itself sends. Fetching it is the backend's job.
 */
export const DGPS_STATUS_URL = "https://egazzete.mahaonline.gov.in/FORMS/CitizenApplicationStatus.aspx";
/** "Change In Name" in the page's service list. */
export const DGPS_SERVICE_CHANGE_IN_NAME = "2239";

export type DgpsAnswer = Omit<DgpsDecision, "checkedAt">;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
/** Text of an HTML fragment: tags out, a few entities decoded, spaces collapsed. */
function textOf(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) =>
      ENTITIES[e.toLowerCase()] ?? (e.startsWith("#x") ? String.fromCodePoint(parseInt(e.slice(2), 16)) : e.startsWith("#") ? String.fromCodePoint(Number(e.slice(1))) : m),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** The contents of the element with this id, as text; undefined when the page has no such element. */
function elementText(html: string, id: string): string | undefined {
  const m = new RegExp(`<(span|a|div|td)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`, "i").exec(html);
  return m ? textOf(m[2]!) : undefined;
}

/** Registration numbers as DGPS prints them: "M-26516837" (other divisions use other letters). */
const REGISTRATION = /^[A-Z]{1,3}-\d{4,}$/;

/**
 * What DGPS said. Never guesses: approved needs both a registration number and "approved"; a message
 * with "reject" is a rejection, word for word; "in process" or no record is not decided; anything else
 * is unreadable, with DGPS's words kept.
 */
export function parseDgpsStatus(html: string): DgpsAnswer {
  const message = elementText(html, "lblStatusMessage");
  const registration = elementText(html, "grdShowDetails_Name_lblRegistrationNo_0");
  const isForm = /id="txtApplicant"/.test(html);
  if (message === undefined && registration === undefined) {
    return isForm ? { outcome: "pending", message: "Not on DGPS's list yet" } : { outcome: "unreadable" };
  }
  const said = message ? { message } : {};
  if (message && /reject/i.test(message)) return { outcome: "rejected", message };
  if (message && /approved by DGPS/i.test(message) && registration && REGISTRATION.test(registration)) {
    const batch = publishedBatch(html);
    return { outcome: "approved", registrationNumber: registration, message, ...(batch ? { gazetteBatch: batch } : {}) };
  }
  if (message && /in process/i.test(message) && !registration) return { outcome: "pending", message };
  return { outcome: "unreadable", ...said };
}

/** The search as the page sends it: its hidden fields, Change In Name, the application ID, Search. */
export function dgpsSearchForm(html: string, applicationId: string): URLSearchParams {
  if (!/id="txtApplicant"/.test(html)) throw new Error("DGPS's status page didn't show its form.");
  const form = new URLSearchParams();
  for (const m of html.matchAll(/<input\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/type="hidden"/i.test(tag)) continue;
    const name = /\bname="([^"]*)"/i.exec(tag)?.[1];
    if (!name) continue;
    form.set(name, textOfAttribute(/\bvalue="([^"]*)"/i.exec(tag)?.[1] ?? ""));
  }
  form.set("ddlServiceName", DGPS_SERVICE_CHANGE_IN_NAME);
  form.set("txtApplicant", applicationId);
  form.set("txtRegistrationNumber", "");
  form.set("btnSearch", "Search");
  return form;
}

const textOfAttribute = (v: string) => v.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'");

/**
 * Spec 0013: once the notice is printed, "View Gazzets" becomes a postback and the page state (plain base64)
 * holds its CommandArgument, the issue's batch number. Unpublished: an empty link and no batch.
 */
function publishedBatch(html: string): string | undefined {
  const link = /<a\b[^>]*\bid="grdShowDetails_Name_lnkBatchNo_0"[^>]*>/i.exec(html)?.[0];
  if (!link || !/href="javascript:__doPostBack\(/i.test(link)) return undefined;
  const state = /\bid="__VIEWSTATE"[^>]*\bvalue="([^"]*)"/i.exec(html)?.[1] ?? /\bname="__VIEWSTATE"[^>]*\bvalue="([^"]*)"/i.exec(html)?.[1];
  if (!state) return undefined;
  let decoded: string;
  try {
    decoded = atob(state);
  } catch {
    return undefined;
  }
  return /CommandArgument[^0-9A-Za-z]{0,8}(\d{1,12})/.exec(decoded)?.[1];
}

/**
 * Spec 0013: the "View Gazzets" request for a published application, from the search's result page: the
 * page's hidden fields, the link's postback target and the search fields. DGPS answers the whole weekly issue
 * as a PDF. Throws when the link isn't working (not published).
 */
export function dgpsGazetteForm(resultHtml: string, applicationId: string): URLSearchParams {
  const link = /<a\b[^>]*\bid="grdShowDetails_Name_lnkBatchNo_0"[^>]*>/i.exec(resultHtml)?.[0];
  // The page writes the quotes as &#39; ("__doPostBack(&#39;grdShowDetails_Name$ctl02$lnkBatchNo&#39;,…)").
  const target = link && /__doPostBack\((?:'|&#39;|&#x27;)([^'&]+)(?:'|&#39;|&#x27;)/.exec(link)?.[1];
  if (!target) throw new Error("This application isn't in the gazette yet.");
  const form = dgpsSearchForm(resultHtml, applicationId);
  form.delete("btnSearch");
  form.set("__EVENTTARGET", target);
  form.set("__EVENTARGUMENT", "");
  return form;
}
