/**
 * Spec 0027 inside Electron: the approval page of a stand-in for DGPS's status page, printed to PDF by the app's own
 * hidden window. Run with portal-e2e. Made-up names and numbers.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { BrowserWindow } from "electron";
import { PDFDocument } from "pdf-lib";
import { approvalPagePdf } from "../src/main/approvals.js";

const id = (n: number) => `265199000000000090000${n}`;
const BANNER = `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="100"><rect width="1050" height="100" fill="#3aa0d8"/><text x="400" y="60" font-size="30" fill="#fff">STAND-IN PAGE</text></svg>`;

/** The page's ids and behaviour as DGPS has them: Search posts the form and the page loads again with the answer. */
function html(applicationId: string, answer: string, picture = "/banner.svg") {
  return `<!doctype html><html><head><title>Stand-in</title><style>body{font:13px Arial}.head{background:#1b6fb0;color:#fff}</style></head><body>
<img src="${picture}" width="100%"><img src="/nowhere.png" style="display:none">
<form method="post"><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc">
<h3>Check Application Status</h3>
<select name="ddlServiceName" id="ddlServiceName"><option value="0">Select</option><option value="2239"${applicationId ? " selected" : ""}>Change In Name</option></select>
<input name="txtApplicant" type="text" id="txtApplicant" value="${applicationId}"><input name="txtRegistrationNumber" id="txtRegistrationNumber">
<input type="submit" name="btnSearch" value="Search" id="btnSearch">${answer}</form></body></html>`;
}
const grid = (reg: string, message: string) =>
  `<table width="100%"><tr class="head"><th>Registration Number</th><th>Old Name</th><th>New Name</th></tr><tr><td><span id="grdShowDetails_Name_lblRegistrationNo_0">${reg}</span></td><td>OLD NAME PATEL</td><td>NEW NAME PATEL</td></tr></table><span id="lblStatusMessage" style="color:red">${message}</span>`;

export async function approvalPagesE2e() {
  const fail = (message: string): never => {
    throw new Error(`approval pages: ${message}`);
  };
  const server = createServer((req, res) => {
    if (req.url === "/banner.svg") return void setTimeout(() => res.writeHead(200, { "content-type": "image/svg+xml" }).end(BANNER), 300);
    if (req.url !== "/status") return void res.writeHead(404).end();
    res.setHeader("content-type", "text/html");
    if (req.method !== "POST") return void res.end(html("", ""));
    let body = "";
    req.on("data", (c: Buffer) => (body += c.toString()));
    req.on("end", () => {
      const form = new URLSearchParams(body);
      const asked = form.get("txtApplicant") ?? "";
      if (form.get("ddlServiceName") !== "2239" || form.get("btnSearch") !== "Search") return void res.end(html(asked, ""));
      const approved = "Your application approved by DGPS.";
      if (asked === id(1)) res.end(html(asked, grid("M-26500001", approved)));
      else if (asked === id(2)) res.end(html(asked, grid("", "Your application is in process")));
      else if (asked === id(3)) res.end(html(asked, grid("M-26500003", approved), "/missing.png"));
      else if (asked === id(4)) res.end(html(asked, grid("M-26500004", approved) + `<div style="height:3000px">long</div>`));
      else if (asked === id(5)) return; // never answers
      else res.end(html(asked, ""));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/status`;
  new BrowserWindow({ show: false }); // left open: closing the last window would end the test run
  try {
    const made = await approvalPagePdf(id(1), "M-26500001", { url });
    if (!made.ok) return fail(made.reason);
    const pdf = await PDFDocument.load(made.bytes);
    const { width, height } = pdf.getPage(0).getSize();
    if (pdf.getPageCount() !== 1 || Math.abs(width - 595) > 2 || Math.abs(height - 842) > 2) fail(`not one A4 page: ${pdf.getPageCount()} of ${width} x ${height}`);
    if (process.env.BC_E2E_OUT) {
      mkdirSync(process.env.BC_E2E_OUT, { recursive: true });
      writeFileSync(join(process.env.BC_E2E_OUT, "approval.pdf"), made.bytes);
    }
    const expectRefused = async (n: number, reason: string, stop: boolean, timeoutMs = 30_000) => {
      const r = await approvalPagePdf(id(n), `M-2650000${n}`, { url, timeoutMs });
      if (r.ok || !r.reason.includes(reason) || r.stop !== stop) fail(`applicant ${n}: ${JSON.stringify(r.ok ? "made" : r)}`);
    };
    await expectRefused(2, "doesn't say approved", false);
    await expectRefused(3, "didn't load fully", false);
    await expectRefused(4, "didn't fit on one page", false);
    await expectRefused(6, "doesn't say approved", false);
    await expectRefused(5, "didn't answer", true, 4_000);
    const wrong = await approvalPagePdf(id(1), "M-26500009", { url });
    if (wrong.ok || !wrong.reason.includes("M-26500001, not M-26500009")) fail("another registration number was accepted");
    const away = await approvalPagePdf(id(1), "M-26500001", { url: "http://127.0.0.1:9/status" });
    if (away.ok || !away.stop) fail("DGPS away wasn't noticed");
    console.log("  approval pages: one A4 page; wrong, unfinished, long and unanswered ones refused");
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
