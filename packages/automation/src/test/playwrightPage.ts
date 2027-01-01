import { existsSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright-core";
import type { Dialog, PortalPage } from "../page.js";

/** Chrome for the tests: CHROME_PATH, the usual Linux install, or the installed Chrome channel. */
export async function launchChrome(): Promise<Browser> {
  const path = process.env.CHROME_PATH ?? ["/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => existsSync(p));
  return chromium.launch(path ? { executablePath: path } : { channel: "chrome" });
}

/** PortalPage on Playwright (tests only; the app uses its own Electron window). */
export function playwrightPage(page: Page): PortalPage {
  const dialogs: Dialog[] = [];
  page.on("dialog", (d) => {
    dialogs.push({ kind: d.type() as Dialog["kind"], message: d.message() });
    void d.accept();
  });
  return {
    async goto(url, timeoutMs = 30_000) {
      await page.goto(url, { timeout: timeoutMs, waitUntil: "load" });
    },
    async url() {
      return page.url();
    },
    evaluate<T>(fn: string, arg?: unknown) {
      return page.evaluate(([src, a]) => (0, eval)(`(${src})`)(a), [fn, arg] as const) as Promise<T>;
    },
    async click(selector, options = {}) {
      if (options.navigation) {
        await Promise.all([page.waitForNavigation({ timeout: options.timeoutMs ?? 30_000, waitUntil: "load" }), page.click(selector)]);
      } else await page.click(selector);
    },
    async setFiles(selector, paths) {
      await page.setInputFiles(selector, paths);
    },
    takeDialogs() {
      return dialogs.splice(0);
    },
    async screenshot() {
      return new Uint8Array(await page.screenshot());
    },
    async savePdf() {
      return new Uint8Array(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
    },
  };
}

/** What the operator does in the portal window: types the username, password and CAPTCHA. */
export async function logInLikeTheOperator(page: Page, aapleSarkar: string, operator: { username: string; password: string; captcha: string }) {
  await page.goto(`${aapleSarkar}/en`);
  await page.fill("#UserName", operator.username);
  await page.fill("#Password", operator.password);
  await page.fill("#Captcha", operator.captcha);
  await Promise.all([page.waitForNavigation(), page.click("#btnLogin")]);
}
