import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import type { PortalUrls } from "../features/gazette-name-change/portal.js";

/**
 * A small copy of Aaple Sarkar and the gazette site, built from docs/portals/gazette-name-change.md, so
 * the automation is tested without touching the real portal. Same field ids, the same login → hand-off
 * → form → preview → second click → upload → payment summary → recovery route, and switches to make
 * each step fail or the login end.
 *
 * Aaple Sarkar runs on 127.0.0.1 and the gazette site on localhost, so each keeps its own cookies, as
 * on the real portal.
 */

export const OPERATOR = { username: "burhani", password: "secret-typed-by-operator", captcha: "7KQ2" };

export type Failure =
  /** The payment site renamed a button the app looks for (the operator continues by hand). */
  | "gateway_changed"
  /** The change-of-name form answers with a server error. */
  | "form"
  /** The portal's own form check refuses the email (as with an unknown email ending). */
  | "reject_email"
  /** The creating click goes through but the next page has no application ID. */
  | "no_id"
  /** The upload page answers with a server error. */
  | "upload_page"
  /** Sending the documents answers with a server error. */
  | "upload_submit"
  /** The payment summary answers with a server error. */
  | "summary"
  /** The payment summary shows a different application's ID. */
  | "summary_other_application"
  /** Aaple Sarkar's receipt page is empty for every application (as on the real portal, 12 Dec 2026). */
  | "receipt_empty"
  /** The attached-documents page refuses an added document. */
  | "attach_refused"
  /** The attached-documents page names the one Photo / Application Form option differently. */
  | "attach_other_wording"
  /** A saved payment-summary address no longer works when opened directly (only by following the portal's own links). */
  | "summary_link_expired"
  /** CallService doesn't give the gazette address (the operator must open the service). */
  | "call_service";

export interface FakeFile {
  name: string;
  size: number;
  bytes?: Uint8Array;
  /** "Document Information" on the attached-documents page. */
  info?: string;
}

export interface FakeApplication {
  id: string;
  fields: Record<string, string>;
  /** File input name (as on the first upload page) → uploaded file. */
  files: Record<string, FakeFile>;
  /** How many times the creating POST ran for it (must stay 1). */
  saves: number;
  /** Set when the operator approved the payment (dd/mm/yyyy). */
  paidOn?: string;
  /** How many times the payment site's QR was shown for it. */
  qrShown?: number;
}

const DISTRICTS = [
  { Value: "517", Text: "Thane" },
  { Value: "518", Text: "Pune" },
];
const TALUKAS: Record<string, Array<{ Value: string; Text: string }>> = {
  "517": [
    { Value: "4201", Text: "Thane" },
    { Value: "4202", Text: "Kalyan" },
  ],
  "518": [{ Value: "4301", Text: "Haveli" }],
};
const VILLAGES: Record<string, Array<{ Value: string; Text: string }>> = {
  "4201": [
    { Value: "5500", Text: "Ghansoli" },
    { Value: "5501", Text: "Airoli" },
  ],
  "4202": [{ Value: "5600", Text: "Titwala" }],
  "4301": [{ Value: "5700", Text: "Wagholi" }],
};

const UPLOAD_SLOTS: Array<[group: number, id: number, label: string]> = [
  [1, 2606, "Driving licence"], [1, 2608, "PAN"], [1, 2610, "Election card"], [1, 2612, "Passport"], [1, 2756, "Aadhaar"],
  [2, 1586, "Ration card"], [2, 1587, "Electricity bill"], [2, 2614, "Aadhaar"],
  [4, 2616, "Birth certificate"], [4, 2618, "LC / Bonafide"],
  [9, 1611, "Affidavit"], [9, 2936, "Leaving certificate"], [9, 2938, "Birth certificate"], [9, 2762, "Marriage certificate"],
  [10, 2622, "Downloaded application form"],
];

/**
 * The attached-documents page (spec 0010, as seen 12 Dec 2026): Document Type numbers, the related
 * document names (every list read on the real page 15 Dec 2026), and the Information the first upload
 * fills in.
 */
const ATTACH_CATEGORIES: Array<[number, string, string]> = [
  [1, "Photo Proof", "PhotoProof"],
  [2, "Address Proof", "AddressProof"],
  [4, "Age Proof(In Case of Minor)", "AgeProof"],
  [9, "Legal Document", "LegalDocument"],
  [10, "Application Form", "ApplicationForm"],
  [11, "Photo", "Photo"],
];
const RELATED: Record<number, string> = {
  2606: "Driving licence", 2608: "PanCard", 2610: "Election Card", 2612: "Passport", 2756: "Adhar Card",
  1586: "Ration Card", 1587: "Electricity Bill", 2614: "Adhar Card",
  2616: "Birth Certificate", 2618: "LC / Bonafide certificate",
  1611: "Affidavit", 2936: "Leaving Certificate", 2938: "Birth Certificate", 2762: "Marriage Certificate",
  2622: "Downloaded Application Form",
};
/** A first-upload input name → [category, related document]. */
function attachedAs(key: string): [number, string] | undefined {
  if (key === "Photoupload") return [11, "Photo"];
  const m = /^file_(\d+)_(\d+)$/.exec(key);
  return m && RELATED[Number(m[2])] ? [Number(m[1]), RELATED[Number(m[2])]!] : undefined;
}
function keyFor(category: number, related: string): string | undefined {
  if (category === 11) return "Photoupload";
  if (category === 10) return "file_10_2622";
  const id = Object.entries(RELATED).find(([id, name]) => name === related && UPLOAD_SLOTS.some(([g, i]) => g === category && i === Number(id)))?.[0];
  return id ? `file_${category}_${id}` : undefined;
}

/** The real form opens with one unrelated village already in the list (seen 12 Dec 2026: "Kari"). */
const STALE_VILLAGE = '<option value="">Select One</option><option value="901109">Kari</option>';

const DEPARTMENT_STR = "2F09BF67795D3D874F709BF6644642113D2888325892D15A";

/** The portal's salutation options (ids as on the real form, 12 Dec 2026). */
const SALUTATIONS: Array<[string, string]> = [
  ["5ccdabed-75f8-4a84-9b43-1842bae435f0", "Shrimati"],
  ["3cfe4419-d4fc-43fa-af38-2636a1173df5", "Kumar"],
  ["51639693-5229-4745-af4d-3bf40c74fd10", "Mr."],
  ["2033f6fc-54d5-465a-8bf0-557d207e3330", "Shri"],
  ["09c5b7fa-97b9-4044-9f48-bf1b0b61fb0b", "Kumari"],
  ["f39a957a-c17c-43be-a76f-c554ce5ef41f", "Ms"],
  ["f368d6c6-4755-40d6-821b-eb2c6271c177", "Mrs"],
];
export const MR = "51639693-5229-4745-af4d-3bf40c74fd10";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function cookies(req: IncomingMessage): Record<string, string> {
  return Object.fromEntries((req.headers.cookie ?? "").split(";").map((c) => c.trim().split("=")).filter((p) => p[0]).map(([k, ...v]) => [k!, v.join("=")]));
}

async function formData(req: IncomingMessage, url: string): Promise<FormData> {
  const request = new Request(url, { method: "POST", headers: req.headers as HeadersInit, body: Readable.toWeb(req) as ReadableStream, duplex: "half" } as RequestInit);
  return request.formData();
}

const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>${body}</body></html>`;

export class FakePortal {
  readonly failures = new Set<Failure>();
  /** Times a saved application's form was reopened (Pay's long way to the payment summary). */
  reopened = 0;
  readonly applications = new Map<string, FakeApplication>();
  /** Villages removed from the live list since the app's copy was taken. */
  readonly removedVillages = new Set<string>();
  private loginToken: string | undefined;
  private departmentToken: string | undefined;
  /** Gazette sessions whose change-of-name page was opened with the hand-off's str (fills the account holder). */
  private readonly profiles = new Set<string>();
  private nextId = 1;
  private aapleServer: Server | undefined;
  private gazetteServer: Server | undefined;
  urls: PortalUrls = { aapleSarkar: "", gazette: "" };

  async start(): Promise<PortalUrls> {
    this.aapleServer = createServer((req, res) => void this.aaple(req, res).catch((e) => this.crash(res, e)));
    this.gazetteServer = createServer((req, res) => void this.gazette(req, res).catch((e) => this.crash(res, e)));
    const listen = (s: Server) => new Promise<number>((r) => s.listen(0, "127.0.0.1", () => r((s.address() as AddressInfo).port)));
    const [a, g] = await Promise.all([listen(this.aapleServer), listen(this.gazetteServer)]);
    this.urls = { aapleSarkar: `http://127.0.0.1:${a}`, gazette: `http://localhost:${g}` };
    return this.urls;
  }

  async stop() {
    await Promise.all([this.aapleServer, this.gazetteServer].map((s) => new Promise((r) => (s ? s.close(r) : r(undefined)))));
  }

  /** The Aaple Sarkar login ends (timeout, or logged in elsewhere). */
  endLogin() {
    this.loginToken = undefined;
  }

  get loggedIn() {
    return this.loginToken !== undefined;
  }

  private crash(res: ServerResponse, e: unknown) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/html" });
    res.end(page("Error", "<h1>Server Error in '/' Application.</h1>"));
  }

  private html(res: ServerResponse, html: string, status = 200, headers: Record<string, string | string[]> = {}) {
    res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", ...headers });
    res.end(html);
  }

  private redirect(res: ServerResponse, to: string, headers: Record<string, string | string[]> = {}) {
    res.writeHead(302, { Location: to, ...headers });
    res.end();
  }

  private serverError(res: ServerResponse) {
    this.html(res, page("Runtime Error", "<h1>Server Error in '/' Application.</h1><p>Runtime Error</p>"), 500);
  }

  // ---------------------------------------------------------------- Aaple Sarkar

  private async aaple(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", this.urls.aapleSarkar);
    const session = cookies(req).ASP_AAPLE;
    const loggedIn = this.loginToken !== undefined && session === this.loginToken;
    const body = async () => new URLSearchParams(await new Response(Readable.toWeb(req) as ReadableStream).text());

    // As on the real portal (12 Dec 2026): "/" and "/en" are the public home even when logged in.
    if (req.method === "GET" && (url.pathname === "/en" || url.pathname === "/" || url.pathname === "/en/Login/Login")) {
      return this.html(res, page("Aaple Sarkar", `<h1>Aaple Sarkar</h1>${loggedIn && url.pathname !== "/en/Login/Login" ? "" : this.loginForm()}`));
    }
    if (req.method === "POST" && url.pathname === "/en/Login") {
      const form = await body();
      if (form.get("UserName") !== OPERATOR.username || form.get("Password") !== OPERATOR.password || form.get("Captcha") !== OPERATOR.captcha) {
        return this.html(res, page("Aaple Sarkar: Login", `<p class="error">Invalid username, password or captcha.</p>${this.loginForm()}`));
      }
      this.loginToken = `T${Math.random().toString(36).slice(2)}`;
      return this.redirect(res, "/en/Forms/Home", { "Set-Cookie": `ASP_AAPLE=${this.loginToken}; Path=/; HttpOnly` });
    }
    if (url.pathname === "/en/Login/LogOff") {
      this.loginToken = undefined;
      return this.redirect(res, "/en", { "Set-Cookie": "ASP_AAPLE=; Path=/; Max-Age=0" });
    }
    if (!loggedIn) {
      if (req.method === "POST") return this.html(res, page("Login", this.loginForm()), 401);
      return this.redirect(res, "/en/Login/Login");
    }
    if (url.pathname === "/en/Forms/Home") {
      const head = ["Sr.No", "Application ID", "Service Name", "Payment Date", "Current Status", "Pending User Action", "Payment Receipt", "Department Dashboard"].map((h) => `<th>${h}</th>`).join("");
      const rows =
        `<tr>${head}</tr>` +
        // Like the real list (seen 12 Dec 2026): only the 5 newest applications, newest first.
        [...this.applications.values()]
          .reverse()
          .slice(0, 5)
          .map(
            (a, i) =>
              `<tr><td>${i + 1}</td><td>${a.id}</td><td>Gazzette Part 2 for Change in Name</td><td>${a.paidOn ?? ""}</td><td>${a.paidOn ? "Under Scrutiny" : "Payment Pending"}</td><td></td><td><a href="/en/PaymentReceipt/Receipt?str=R${a.id}">Download</a></td><td><a href="#">Go To Department Dashboard</a></td></tr>`,
          )
          .join("");
      return this.html(
        res,
        page(
          "Aaple Sarkar",
          `<header>Welcome, BURHANI COMPUGRAPHY <a class="btn-danger" href="/en/Login/LogOff">Logout</a></header>
          <nav><a href="/en/Department/NotifiedServices?str=${DEPARTMENT_STR}">Industries, Energy and Labour Department</a></nav>
          <h2>Your transaction history</h2><table>${rows}</table>
          <button id="btnServiceProceed" onclick="proceed()">Proceed</button>
          <script>
            // What the operator's own click does: a blank tab first, pointed at the gazette address once CallService answers.
            function proceed() {
              var tab = window.open("", "_blank");
              fetch("/en/Department/CallService", { method: "POST", headers: { "X-From-Page": "1" }, body: "" })
                .then(function (r) { return r.json(); })
                .then(function (url) { tab.location.href = url; });
            }
          </script>`,
        ),
      );
    }
    if (url.pathname === "/en/Department/NotifiedServices") {
      this.departmentToken = crypto.randomUUID();
      return this.html(
        res,
        page(
          "Industries, Energy and Labour Department",
          `<form id="TheForm" method="post" action="/en/Department/NotifiedService">
            <input type="hidden" id="hdnDepartment" name="Department" value="LabDept">
            <select id="ddlDepartment" name="Client_Code"><option value="">---Select---</option><option value="DGPS">Directorate of Government Printing and Stationary</option><option value="Labour">Labour Department</option></select>
            <div id="ServiceName"></div>
            <input type="button" id="btnProceed" name="Command" value="Proceed">
            <input type="hidden" id="HdnRbtnVal" name="HdnRbtnVal" value="1">
            <input type="hidden" id="HdnToken" name="HdnToken" value="${this.departmentToken}">
          </form>
          <script>
            document.getElementById("ddlDepartment").addEventListener("change", function () {
              fetch("/en/Department/BindServices?Department=" + this.value).then(function (r) { return r.json(); }).then(function (list) {
                var box = document.getElementById("ServiceName");
                box.innerHTML = list.map(function (s, i) { return '<div><input type="radio" name="radServices" id="rbtn' + i + '" value="' + s.Value + '" class="rbtncls">' + s.Text + "</div>"; }).join("");
              });
            });
          </script>`,
        ),
      );
    }
    if (url.pathname === "/en/Department/BindServices") {
      await new Promise((r) => setTimeout(r, 150));
      // "call_service": the service isn't offered where the app looks (the operator's own route still works).
      const list =
        url.searchParams.get("Department") === "DGPS" && !this.failures.has("call_service")
          ? [{ Text: "Gazzette Part 2 for Change in Religion", Value: "2238" }, { Text: "Gazzette Part 2 for Change in Name", Value: "2239" }]
          : [];
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(list));
    }
    if (url.pathname === "/en/PaymentReceipt/Receipt") {
      // As seen 12 Dec 2026 (receipt_empty): the same page with blank boxes for every application.
      if (this.failures.has("receipt_empty")) return this.html(res, page("Receipt", `<input class="form-control"><input class="form-control"><p>Use the Application Id to track the current status of your application.</p>`));
      const app = this.applications.get((url.searchParams.get("str") ?? "").slice(1));
      if (!app?.paidOn) return this.html(res, page("Receipt", `<input class="form-control"><p>Use the Application Id to track the current status of your application.</p>`));
      res.writeHead(200, { "Content-Type": "application/pdf" });
      return res.end(`%PDF-1.4\n% Receipt for application ${app.id}, paid ${app.paidOn}, Rs 700\n%%EOF\n`);
    }
    if (url.pathname.startsWith("/PGREQ/") || url.pathname.startsWith("/billdesk/")) return this.gateway(req, res, url);
    // "Go To Department Dashboard" on the list: a gazette address for one application (GET, JSON).
    if (url.pathname === "/en/Department/GridCallService") {
      res.writeHead(200, { "Content-Type": "application/json" });
      const appid = url.searchParams.get("Appid") ?? "";
      return res.end(JSON.stringify(this.applications.has(appid) ? `${this.urls.gazette.replace(/^https:/, "http:")}/Home/DHome?str=${this.loginToken}&ns=2239&ULBID=NA&ULBDistrict=NA&Appid=${appid}` : ""));
    }
    if (req.method === "POST" && url.pathname === "/en/Department/CallService") {
      const form = await body();
      const fromOperator = req.headers["x-from-page"] === "1";
      const valid = form.get("HdnToken") === this.departmentToken && form.get("Client_Code") === "DGPS" && form.get("radServices") === "2239" && form.get("Department") === "LabDept";
      res.writeHead(200, { "Content-Type": "application/json" });
      // The real answer is an http:// address for an https site.
      return res.end(JSON.stringify(fromOperator || valid ? `${this.urls.gazette}/Home/DHome?str=${this.loginToken}&ns=2239&lang=en` : ""));
    }
    this.html(res, page("Not found", "<h1>404</h1>"), 404);
  }

  // ---------------------------------------------------------------- Payment site (stands in for molpg + BillDesk)

  /** The buttons come in a different order on each visit, as the real site's layout varies. */
  private shuffle<T>(items: T[]): T[] {
    return items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }

  private async gateway(req: IncomingMessage, res: ServerResponse, url: URL) {
    const form = req.method === "POST" ? new URLSearchParams(await new Response(Readable.toWeb(req) as ReadableStream).text()) : url.searchParams;
    const id = form.get("ApplicationID") ?? url.searchParams.get("app") ?? "";
    const app = this.applications.get(id);
    if (!app) return this.html(res, page("Error", "<h1>Invalid payment request</h1>"), 400);
    const a = (href: string, text: string) => `<a href="${href}?app=${id}">${text}</a>`;
    switch (url.pathname) {
      case "/PGREQ/PaymentMode.aspx": {
        const tabs = this.shuffle([`<a href="#" onclick="return false">Wallet/UPI</a>`, `<a href="#" onclick="document.getElementById('banks').style.display='block';return false">Net Banking</a>`, `<a href="#" onclick="return false">Debit Card</a>`]);
        const banks = this.shuffle([a("/PGREQ/Request.aspx", "Pay Gov India (All banks)"), `<a href="#">State Bank of India</a>`, `<a href="#">HDFC Bank</a>`]);
        return this.html(res, page("Payment mode", `<h1>Select payment mode</h1><nav>${tabs.join(" ")}</nav><div id="banks" style="display:none">${banks.join("<br>")}</div>`));
      }
      case "/PGREQ/Request.aspx":
        return this.html(res, page("Confirm", `<p>Application ${id}, amount ₹ 700.00</p><form method="get" action="/billdesk/pay"><input type="hidden" name="app" value="${id}"><input type="submit" id="CPH_btnSubmit" value="Submit"></form>`));
      case "/billdesk/pay": {
        const upi = this.failures.has("gateway_changed") ? "BHIM / Other apps" : "UPI";
        const options = this.shuffle([`<button onclick="return false">Cards</button>`, `<button onclick="return false">Net Banking</button>`, `<button onclick="location.href='/billdesk/upi?app=${id}'">${upi}</button>`]);
        return this.html(res, page("BillDesk", `<h1>Pay ₹ 700.00</h1>${options.join(" ")}`));
      }
      case "/billdesk/upi":
        return this.html(res, page("BillDesk UPI", `<p>Pay using any UPI app</p><button id="qrbtn" onclick="location.href='/billdesk/qr?app=${id}'">Show QR</button>`));
      case "/billdesk/qr":
        app.qrShown = (app.qrShown ?? 0) + 1;
        // After the operator approves on their phone, the site sends the window back to the portal.
        return this.html(
          res,
          page(
            "BillDesk QR",
            `<p>Scan this QR with any UPI app. It expires in 5 minutes.</p><div id="qr" style="width:120px;height:120px;background:#000"></div>
            <script>setInterval(function () { fetch("/billdesk/status?app=${id}").then(function (r) { return r.text(); }).then(function (t) { if (t === "paid") location.href = "/en/Forms/Home"; }); }, 500);</script>`,
          ),
        );
      case "/billdesk/status":
        res.writeHead(200, { "Content-Type": "text/plain" });
        return res.end(app.paidOn ? "paid" : "pending");
      default:
        return this.html(res, page("Not found", "<h1>404</h1>"), 404);
    }
  }

  /** What happens when the operator scans the QR and approves on their phone (tests only). */
  approvePayment(applicationId: string, paidOn = "12/12/2026") {
    const app = this.applications.get(applicationId);
    if (!app) throw new Error(`no application ${applicationId}`);
    app.paidOn = paidOn;
  }

  private loginForm() {
    return `<form id="frmLogin" method="post" action="/en/Login">
      <label>Username <input id="UserName" name="UserName"></label>
      <label>Password <input id="Password" name="Password" type="password"></label>
      <label>Captcha <span id="captchaImage">${OPERATOR.captcha}</span> <input id="Captcha" name="Captcha"></label>
      <label>District <select id="District" name="District"><option value="517">Thane</option></select></label>
      <button id="btnLogin" type="submit">Login</button>
    </form>`;
  }

  // ---------------------------------------------------------------- Gazette site

  private async gazette(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", this.urls.gazette);
    const path = url.pathname;

    if (path === "/Home/DHome") {
      const token = url.searchParams.get("str");
      if (!token || token !== this.loginToken) return this.html(res, page("Session expired", "<h1>Your session has expired. Please login again through Aaple Sarkar.</h1>"));
      return this.redirect(res, `/Home?str=S${token}`, { "Set-Cookie": `ASP_GAZ=${token}; Path=/; HttpOnly` });
    }
    const handedOver = this.loginToken !== undefined && cookies(req).ASP_GAZ === this.loginToken;
    if (!handedOver) return this.html(res, page("Session expired", "<h1>Your session has expired. Please login again through Aaple Sarkar.</h1>"));

    // The gazette's Pay Slip (seen 12 Dec 2026): any application by ID; the transaction number and date
    // are filled only once it's paid. Without a DistrictId the page comes back empty.
    if (path === "/MakePayment/ViewPayementRecipt") {
      const app = url.searchParams.get("DistrictId") ? this.applications.get(url.searchParams.get("ApplicationId") ?? "") : undefined;
      const txn = app?.paidOn ? `2612122239${app.id.slice(-8)}` : "";
      return this.html(
        res,
        page(
          "Pay Slip",
          // Laid out as the real one prints (seen 1 Jan 2027): the site's heading on page 1, the receipt on
          // page 2 with a Print button over it, the site's footer, and an empty page 3.
          `<style>body { background: #e8e4de } .sheet { break-inside: avoid; min-height: 900px } td { padding: 6px }</style>
          <div id="wrapper"><div id="header"><h1>Directorate of Government Printing &amp; Stationary</h1>Welcome BURHANI COMPUGRAPHY ! <a href="/Home/LogOff">Log Out</a></div>
          <div id="main"><div class="sheet"><input type="button" value="Print" onclick="window.print()">
          <table border="1" width="100%"><tr><td><p>पोचपावती</p><p>रोख ज्ञाप</p></td></tr>
          <tr><td><p>अर्ज क्रमांक : ${app?.id ?? ""}</p><p>अर्जाची तारीख : 12/12/2026</p>
          <p>व्यवहार क्रमांक : ${txn}</p><p>व्यवहार तारीख : ${app?.paidOn ?? ""}</p>
          <p>अर्जाचे नाव : Gazette Advertizement (Change Of Name)</p><p>विभाग फी : 700.00</p></td></tr>
          <tr><td>विक्रेता / रोखपाल</td></tr></table>
          <p>Visit our website www.mahaonline.gov.in and verify your certificate by using the barcode.</p></div></div>
          <div id="footer" style="break-after: page"><a href="#">Disclaimer and Policies</a><p>Copyright © 2021, All Rights Reserved.</p></div><div style="height: 300px">&nbsp;</div></div>`,
        ),
      );
    }
    if (path === "/Home") {
      const str = url.searchParams.get("str") ?? "";
      return this.html(
        res,
        page("Gazette", `<p>Welcome BURHANI COMPUGRAPHY</p><a href="/TransactionHist?str=${str}">Transaction History</a> <a href="/Name?str=${str}">Gazette Advertizement (Change Of Name)</a>`),
      );
    }
    if (path === "/Name" && req.method === "GET") {
      if (url.searchParams.get("str") === `S${this.loginToken}`) this.profiles.add(this.loginToken!);
      return this.html(res, page("Change in Name", `<p>Download Form</p><label><input type="checkbox" id="chekReg"> I accept above conditions</label><input type="button" id="BtnNext" value="Next" disabled>`));
    }
    if (path === "/Religion/FillDropDownList") {
      const id = url.searchParams.get("id") ?? "";
      const key = url.searchParams.get("key");
      await new Promise((r) => setTimeout(r, 400));
      const list = key === "SubDistrict" ? (TALUKAS[id] ?? []) : key === "Village" ? (VILLAGES[id] ?? []).filter((v) => !this.removedVillages.has(v.Value)) : [];
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(list));
    }
    if (path === "/Name/ChangeInName" && req.method === "GET") {
      if (this.failures.has("form")) return this.serverError(res);
      const appId = url.searchParams.get("Appid");
      if (appId) {
        this.reopened++;
        const app = this.applications.get(appId);
        if (!app || url.searchParams.get("LoginName") !== OPERATOR.username || url.searchParams.get("Dist") !== app.fields.DistrictId) {
          return this.html(res, page("Error", "<h1>Application not found.</h1>"));
        }
        return this.html(res, page("Change in Name", this.form(this.profiles.has(this.loginToken!), app)));
      }
      return this.html(res, page("Change in Name", this.form(this.profiles.has(this.loginToken!))));
    }
    if (path === "/Name/ChangeInName" && req.method === "POST") {
      const data = await formData(req, url.href);
      const fields = Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
      const existing = fields.Appid ? this.applications.get(fields.Appid) : undefined;
      if (existing) {
        Object.assign(existing.fields, fields);
        const next = Object.keys(existing.files).length ? `/Aspx/PressAttach.aspx?str=${existing.id}` : `/Document?str=${existing.id}`;
        return this.redirect(res, next);
      }
      const id = `2651${String(Date.now()).slice(-8)}${String(this.nextId++).padStart(10, "0")}`;
      this.applications.set(id, { id, fields, files: {}, saves: 1 });
      if (this.failures.has("no_id")) return this.html(res, page("Upload", "<p>Please wait…</p>"));
      return this.redirect(res, `/Document?str=${id}`);
    }
    if (path === "/Document" && req.method === "GET") {
      if (this.failures.has("upload_page")) return this.serverError(res);
      const app = this.applications.get(url.searchParams.get("str") ?? "");
      if (!app) return this.html(res, page("Error", "<h1>Invalid request</h1>"));
      return this.html(res, page("Upload documents", this.uploadPage(app)));
    }
    if (path === "/Document" && req.method === "POST") {
      const data = await formData(req, url.href);
      if (this.failures.has("upload_submit")) return this.serverError(res);
      const app = this.applications.get(String(data.get("ApplicationID") ?? ""));
      if (!app) return this.html(res, page("Error", "<h1>Invalid request</h1>"));
      for (const [name, value] of data.entries()) {
        if (typeof value === "string" || value.size === 0) continue;
        const info = ATTACH_CATEGORIES.find(([c]) => c === attachedAs(name)?.[0])?.[2];
        app.files[name] = { name: value.name, size: value.size, bytes: new Uint8Array(await value.arrayBuffer()), ...(info ? { info } : {}) };
      }
      return this.redirect(res, `/MakePayment/Summary?str=${app.id}`);
    }
    if (path === "/Aspx/PressAttach.aspx") return this.pressAttach(req, res, url);
    if (path === "/MakePayment/Summary") {
      if (this.failures.has("summary")) return this.serverError(res);
      if (this.failures.has("summary_link_expired") && !req.headers.referer) return this.html(res, page("Error", "<h1>Session expired</h1>"));
      const app = this.applications.get(url.searchParams.get("str") ?? "");
      if (!app) return this.html(res, page("Error", "<h1>Invalid request</h1>"));
      return this.html(
        res,
        page("Payment summary", `<table><tr><td>Application ID</td><td>${this.failures.has("summary_other_application") ? "2651990000000000999999" : app.id}</td></tr><tr><td>Applicant</td><td>BURHANI COMPUGRAPHY</td></tr><tr><td>Department fee</td><td>₹ 700.00</td></tr></table>
        <form method="post" action="${this.urls.aapleSarkar}/PGREQ/PaymentMode.aspx"><input type="hidden" name="ApplicationID" value="${app.id}"><input type="hidden" name="Amount" value="700"><input type="submit" id="btnPay" value="Proceed To Payment"></form>`),
      );
    }
    if (path === "/TransactionHist") {
      const rows = [...this.applications.values()].map((a) => `<tr><td>${a.id}</td><td>${esc(a.fields.ToFrtName ?? "")} ${esc(a.fields.ToLastName ?? "")}</td><td>Payment Pending</td></tr>`).join("");
      return this.html(res, page("History", `<table>${rows}</table>`));
    }
    this.html(res, page("Not found", "<h1>404</h1>"), 404);
  }

  private form(profile: boolean, app?: FakeApplication) {
    const v = (id: string) => esc(app?.fields[id] ?? "");
    const text = (id: string, label: string, extra = "") => `<label>${label} <input id="${id}" name="${id}" value="${v(id)}" ${extra}></label>`;
    const options = (list: Array<{ Value: string; Text: string }>, selected?: string) =>
      `<option value="">--Select One--</option>${list.map((o) => `<option value="${o.Value}"${o.Value === selected ? " selected" : ""}>${o.Text}</option>`).join("")}`;
    const d = app?.fields.DistrictId;
    const t = app?.fields.TalukaId;
    return `<form id="frmName" method="post" enctype="multipart/form-data" action="/Name/ChangeInName">
      ${app ? `<input type="hidden" name="Appid" value="${app.id}">` : ""}
      <fieldset><legend>Category</legend>
        <label><input type="checkbox" id="OpenCategory" name="OpenCategory" value="true"${app ? " checked" : ""}> Open</label>
        <label><input type="checkbox" id="IsBackward" name="IsBackward" value="true"> Backward</label>
        <label><input type="checkbox" id="OBCCategory" name="OBCCategory" value="true"> OBC</label>
        <label><input type="checkbox" id="isMinor" name="isMinor" value="true"> Minor</label>
      </fieldset>
      <label>Salutation <select id="ddSalutation" name="ddSalutation" onchange="changeSalutation()"><option value="">Select One</option>${SALUTATIONS.map(([id, text]) => `<option value="${id}"${v("ddSalutation") === id ? " selected" : ""}>${text}</option>`).join("")}</select></label>
      <label>Full name <input id="FullName" name="FullName" value="${profile ? "BURHANI COMPUGRAPHY" : ""}" disabled></label>
      <label>Mobile <input id="Mobile" name="Mobile" value="${profile ? "9822000000" : ""}" disabled></label>
      <label>Birth date <input id="DOB" name="DOB" value="${v("DOB")}" readonly onblur="DOBlur()"></label> <span id="Age"></span>
      <label>Gender <select id="Gender" name="Gender"><option value="">--Select--</option><option value="M"${v("Gender") === "M" ? " selected" : ""}>Male</option><option value="F">Female</option><option value="T">Transgender</option></select></label>
      ${text("LandLine", "Landline", 'maxlength="11"')}
      ${text("Address", "Address", 'maxlength="100"')}
      ${text("EmailID", "Email")}
      ${text("Uid", "Aadhaar")}
      <label>District <select id="DistrictId" name="DistrictId" onchange="loadList(this.value, 'SubDistrict', 'TalukaId')">${options(DISTRICTS, d)}</select></label>
      <label>Taluka <select id="TalukaId" name="TalukaId" onchange="loadList(this.value, 'Village', 'VillageId')">${options(d ? (TALUKAS[d] ?? []) : [], t)}</select></label>
      <label>Village <select id="VillageId" name="VillageId">${t ? options(VILLAGES[t] ?? [], app?.fields.VillageId) : STALE_VILLAGE}</select></label>
      ${text("PinCode", "Pincode")}
      ${text("FrmFirstName", "Old first name")} ${text("FrmMiddleName", "Old middle name")} ${text("FrmLastName", "Old last name")}
      ${text("ToFrtName", "New first name")} ${text("ToMiddleName", "New middle name")} ${text("ToLastName", "New last name")}
      ${text("Reasion", "Reason", 'maxlength="500"')}
      <label><input type="checkbox" id="ChkAccept" onchange="document.getElementById('btnProceed').disabled = !this.checked"> I solemnly declare…</label>
      <button type="button" id="btnProceed" disabled onclick="ValidateData()">Proceed</button>
      <div id="divPopup" style="display:none">
        <p>Preview</p>
        <input type="text" id="FormsPH_lbl_OldFName" readonly> <input type="text" id="FormsPH_lbl_OldLName" readonly>
        <input type="text" id="FormsPH_lbl_NewFname" readonly> <input type="text" id="FormsPH_lbl_MName" readonly> <input type="text" id="FormsPH_lbl_Lname" readonly>
      </div>
      <div id="msgBox" class="msgBox" style="display:none"><div class="msgBoxTitle">Information</div><div class="msgBoxContent"></div></div>
    </form>
    <script>
      var previewed = false;
      var rejectEmail = ${this.failures.has("reject_email")};
      function changeSalutation() { var s = document.getElementById("ddSalutation").value; if (s === "${MR}") document.getElementById("Gender").value = "M"; }
      // As the real portal's FillDropdownList: the old options stay until the answer arrives, then
      // "Select One" (value -1) and the new ones. Nothing clears the village list when the district changes.
      function loadList(parent, key, target) {
        fetch("/Religion/FillDropDownList?id=" + parent + "&key=" + key).then(function (r) { return r.json(); }).then(function (list) {
          var el = document.getElementById(target);
          el.innerHTML = '<option value="-1">Select One</option>';
          list.forEach(function (o) { var opt = document.createElement("option"); opt.value = o.Value; opt.text = o.Text; el.appendChild(opt); });
        });
      }
      function DOBlur() {
        var p = document.getElementById("DOB").value.split("/");
        var age = Math.floor((Date.now() - new Date(+p[2], +p[1] - 1, +p[0]).getTime()) / 31557600000);
        document.getElementById("Age").innerText = isNaN(age) ? "" : age;
        return age;
      }
      function val(id) { return (document.getElementById(id).value || "").trim(); }
      function alertPopup(title, text) {
        var box = document.getElementById("msgBox");
        box.querySelector(".msgBoxContent").innerHTML = text;
        box.style.display = "block";
      }
      function ValidateData() {
        var e = "";
        if (!val("FullName")) e = "Please Enter Full Name.";
        else if (!document.getElementById("OpenCategory").checked && !document.getElementById("IsBackward").checked && !document.getElementById("OBCCategory").checked) e = "Please select category";
        else if (!val("ddSalutation")) e = "Please select salutation";
        else if (!val("DOB") || !(DOBlur() >= 18)) e = "Applicant age should be 18 years or above";
        else if (!val("Gender")) e = "Please select gender";
        else if (!val("Address") || val("Address").length > 100) e = "Please enter address";
        else if (rejectEmail || !/^[^@\\s]+@[^@\\s]+\\.(com|in|org|net|co\\.in|gov\\.in)$/i.test(val("EmailID"))) e = "Please enter valid Email Id.";
        else if (!val("DistrictId") || !val("TalukaId") || !val("VillageId")) e = "Please select district, taluka and village";
        else if (!/^4\\d{5}$/.test(val("PinCode"))) e = "Please enter valid pincode";
        else if (!val("FrmFirstName") || !val("ToFrtName")) e = "Please enter first name";
        else if (!val("Reasion")) e = "Please enter reason";
        // As on the real portal: errors in its message box, then a preview dialog with the names in read-only boxes.
        if (e) { alertPopup("Information", "<br /> - " + e); return; }
        if (!previewed) {
          previewed = true;
          document.getElementById("FormsPH_lbl_OldFName").value = val("FrmFirstName");
          document.getElementById("FormsPH_lbl_OldLName").value = val("FrmLastName");
          document.getElementById("FormsPH_lbl_NewFname").value = val("ToFrtName");
          document.getElementById("FormsPH_lbl_MName").value = val("ToMiddleName");
          document.getElementById("FormsPH_lbl_Lname").value = val("ToLastName");
          document.getElementById("divPopup").style.display = "block";
          return;
        }
        document.getElementById("frmName").submit();
      }
    </script>`;
  }

  /** The attached-documents page, as seen on the real portal 12 Dec 2026 (spec 0010). */
  private async pressAttach(req: IncomingMessage, res: ServerResponse, url: URL) {
    const app = this.applications.get(url.searchParams.get("str") ?? "");
    if (!app) return this.html(res, page("Error", "<h1>Invalid request</h1>"));
    let message = "";
    // As on the real page: after a postback the two lists come back showing the last choice.
    let lastCategory = "";
    let lastRelated = "";
    if (req.method === "POST") {
      const data = await formData(req, url.href);
      lastCategory = String(data.get("ddlDocumentCategory") ?? "");
      lastRelated = /^\d+:::(.+?):::/.exec(String(data.get("CascadingDropAttach_ClientState") ?? ""))?.[1] ?? "";
      const target = String(data.get("__EVENTTARGET") ?? "");
      const rows = Object.keys(app.files);
      const row = /^AttachmentDisplayGrid\$ctl(\d+)\$(LinkButton1|lnbkDelete)$/.exec(target);
      if (row) {
        const key = rows[Number(row[1]) - 2];
        if (key && row[2] === "lnbkDelete") delete app.files[key];
        if (key && row[2] === "LinkButton1") {
          const f = app.files[key]!;
          res.writeHead(200, { "Content-Type": "application/octectstream", "Content-Disposition": `attachment;filename=${f.name}.jpg` });
          return res.end(f.bytes ?? new Uint8Array());
        }
      } else if (data.has("Countinue")) {
        return this.redirect(res, `/MakePayment/Summary?str=${app.id}`);
      } else if (data.has("Add")) {
        const category = Number(data.get("ddlDocumentCategory"));
        const related = /^\d+:::(.+?):::/.exec(String(data.get("CascadingDropAttach_ClientState") ?? ""))?.[1] ?? "";
        const file = data.get("FileUpload1");
        const key = keyFor(category, related);
        if (this.failures.has("attach_refused")) message = "Document not uploaded.";
        else if (!key || typeof file === "string" || !file || file.size === 0) message = "Please select document type, related document and file.";
        else if (!/\.jpe?g$/i.test(file.name) || file.size > 1024 * 1024) message = "Upload only .jpeg, .jpg file of size upto 1MB.";
        else {
          const info = String(data.get("txt_DocInfo") ?? "");
          app.files[key] = { name: file.name, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()), ...(info ? { info } : {}) };
        }
      }
    }
    const rows = Object.entries(app.files)
      .map(([key, f], i) => {
        const [category, related] = attachedAs(key) ?? [0, key];
        const type = ATTACH_CATEGORIES.find(([c]) => c === category)?.[1] ?? "";
        const ctl = String(i + 2).padStart(2, "0");
        return `<tr><td>${i + 1}</td><td>${esc(type)}</td><td>${esc(related)}</td><td>${app.id}.jpg</td><td>${esc(f.name)}</td><td>${esc(f.info ?? "")}</td>
          <td><a id="AttachmentDisplayGrid_LinkButton1_${i}" href="javascript:__doPostBack('AttachmentDisplayGrid$ctl${ctl}$LinkButton1','')">View</a></td>
          <td><a id="AttachmentDisplayGrid_lnbkDelete_${i}" href="javascript:__doPostBack('AttachmentDisplayGrid$ctl${ctl}$lnbkDelete','')">Delete</a></td></tr>`;
      })
      .join("");
    const other = this.failures.has("attach_other_wording");
    const lists = JSON.stringify(
      Object.fromEntries(
        ATTACH_CATEGORIES.map(([c]) => [
          c,
          other && c === 11 ? ["Passport Size Photograph"] : other && c === 10 ? ["Signed Form"] : UPLOAD_SLOTS.filter(([g]) => g === c).map(([, id]) => RELATED[id]!).concat(c === 11 ? ["Photo"] : []),
        ]),
      ),
    );
    return this.html(
      res,
      page(
        "Document Upload",
        `<form id="form1" method="post" action="/Aspx/PressAttach.aspx?str=${app.id}" enctype="multipart/form-data">
        <input type="hidden" name="__EVENTTARGET" id="__EVENTTARGET" value=""><input type="hidden" name="__EVENTARGUMENT" value="">
        <h3>Document Upload: Your Application Id : ${app.id}</h3>
        ${message ? `<span id="lblMessage" class="error">${esc(message)}</span>` : ""}
        <select id="ddlDocumentCategory" name="ddlDocumentCategory"><option value="">---Select---</option>${ATTACH_CATEGORIES.map(([c, t]) => `<option value="${c}">${esc(t)}</option>`).join("")}</select>
        <input type="hidden" id="DocumentCascading_ClientState" name="DocumentCascading_ClientState" value="::::::">
        <select id="DropAttach" name="DropAttach"><option value="">---Select---</option></select>
        <input type="hidden" id="CascadingDropAttach_ClientState" name="CascadingDropAttach_ClientState" value="::::::">
        <input type="file" id="FileUpload1" name="FileUpload1"> Upload only .jpeg, .jpg file of size upto 1MB.
        <input type="text" id="txt_DocInfo" name="txt_DocInfo">
        <input type="submit" id="Add" name="Add" value="Add" onclick="return validateValues();">
        <table id="AttachmentDisplayGrid"><tr><th></th><th>Document Type</th><th>Related Document</th><th>File Name</th><th>Original FileName</th><th>Information</th><th>View</th><th>Delete</th></tr>${rows}</table>
        <input type="submit" id="Countinue" name="Countinue" value="Continue">
        <input type="hidden" id="hiddAppId" name="hiddAppId" value="${app.id}">
      </form>
      <script>
        const LISTS = ${lists};
        function __doPostBack(t, a) { document.getElementById("__EVENTTARGET").value = t; document.getElementById("form1").submit(); }
        const cat = document.getElementById("ddlDocumentCategory"), rel = document.getElementById("DropAttach");
        const fill = (c) => {
          rel.innerHTML = '<option value="">---Select---</option>';
          for (const name of LISTS[c] || []) rel.add(new Option(name, c));
        };
        // The last choice, restored after the postback (seen on the real page: Address Proof → Adhar Card).
        const last = ${JSON.stringify({ category: lastCategory, related: lastRelated })};
        if (last.category) {
          cat.value = last.category;
          fill(last.category);
          const i = [...rel.options].findIndex((o) => o.text === last.related);
          if (i > 0) rel.selectedIndex = i;
        }
        cat.addEventListener("change", () => {
          document.getElementById("DocumentCascading_ClientState").value = cat.value + ":::" + cat.selectedOptions[0].text + ":::";
          // The old list stays until the web service answers, every new option carrying the category number.
          const c = cat.value;
          setTimeout(() => fill(c), 600);
        });
        rel.addEventListener("change", () => {
          document.getElementById("CascadingDropAttach_ClientState").value = rel.value + ":::" + rel.selectedOptions[0].text + ":::";
        });
      </script>`,
      ),
    );
  }

  private uploadPage(app: FakeApplication) {
    const slots = UPLOAD_SLOTS.map(([g, id, label]) => `<div><label><input type="checkbox" id="chk_${g}_${id}" name="chk_${g}_${id}"> ${label}</label> <input type="file" id="file_${g}_${id}" name="file_${g}_${id}"></div>`).join("");
    return `<form id="frmDocument" method="post" enctype="multipart/form-data" action="/Document">
      <input type="hidden" name="ApplicationID" id="ApplicationID" value="${app.id}">
      <p>Application ID ${app.id}</p>
      <div><label>Photo <input type="file" id="Photoupload" name="Photoupload"></label></div>
      ${slots}
      <button type="button" id="btnDocuments" onclick="validate_final()">Submit</button>
    </form>
    <script>
      function validate_final() {
        if (!document.getElementById("Photoupload").files.length) { alert("Please upload photo"); return; }
        if (confirm("Are you sure you want to submit the documents?")) document.getElementById("frmDocument").submit();
      }
    </script>`;
  }
}
