import type { WebContents } from "electron";
import type { Dialog, PortalPage } from "@bc/automation";

/**
 * PortalPage on an Electron window, through Chromium's own control channel (webContents.debugger).
 * No second browser is shipped and no debugging port is opened.
 */
export function electronPage(wc: WebContents): PortalPage {
  const dialogs: Dialog[] = [];
  const cdp = wc.debugger;
  let ready: Promise<void> | undefined;

  /** Sends a control-channel command, waiting out the moment a page swaps processes while loading. */
  async function send<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return (await cdp.sendCommand(method, params)) as T;
      } catch (e) {
        if (attempt >= 20 || !/target closed|not attached|detached/i.test(String(e))) throw e;
        await new Promise((r) => setTimeout(r, 150));
        await enable();
      }
    }
  }

  async function enable() {
    if (!cdp.isAttached()) cdp.attach("1.3");
    await cdp.sendCommand("Page.enable").catch(() => undefined);
    await cdp.sendCommand("DOM.enable").catch(() => undefined);
  }

  const attach = () =>
    (ready ??= (async () => {
      if (!cdp.isAttached()) cdp.attach("1.3");
      cdp.on("message", (_e, method, params: { type?: Dialog["kind"]; message?: string }) => {
        if (method !== "Page.javascriptDialogOpening") return;
        dialogs.push({ kind: params.type ?? "alert", message: params.message ?? "" });
        void cdp.sendCommand("Page.handleJavaScriptDialog", { accept: true }).catch(() => undefined);
      });
      cdp.on("detach", () => (ready = undefined));
      // A new page (possibly in a new process) needs its dialogs watched again.
      wc.on("dom-ready", () => void enable());
      // Not awaited: before the first page loads, the channel holds commands until it does.
      void enable();
    })());

  /** Resolves when the next page has loaded (or failed to). */
  const nextLoad = (timeoutMs: number) =>
    new Promise<void>((resolve, reject) => {
      const done = (error?: Error) => {
        clearTimeout(timer);
        wc.off("did-finish-load", ok);
        wc.off("did-fail-load", failed);
        if (error) reject(error);
        else resolve();
      };
      const ok = () => done();
      const failed = (_e: unknown, code: number, description: string) => {
        if (code !== -3) done(new Error(`Page didn't load: ${description}`)); // -3: replaced by another navigation
      };
      const timer = setTimeout(() => done(new Error("The page took too long to load.")), timeoutMs);
      wc.on("did-finish-load", ok);
      wc.on("did-fail-load", failed);
    });

  async function evaluate<T>(fn: string, arg?: unknown): Promise<T> {
    await attach();
    // executeJavaScript follows the page across loads; the result comes back as plain data.
    return (await wc.executeJavaScript(`(${fn})(${JSON.stringify(arg ?? null)})`, true)) as T;
  }

  return {
    async goto(url, timeoutMs = 30_000) {
      await attach();
      const loaded = nextLoad(timeoutMs);
      wc.loadURL(url).catch(() => undefined); // the outcome comes from nextLoad (redirects reject loadURL)
      await loaded;
    },
    async url() {
      return wc.getURL();
    },
    evaluate,
    async click(selector, options = {}) {
      const loaded = options.navigation ? nextLoad(options.timeoutMs ?? 30_000) : undefined;
      // Not awaited: a confirm box opened by the click holds the script until it's answered.
      const clicked = evaluate<void>("(s) => { const el = document.querySelector(s); if (!el) throw new Error('Nothing to click: ' + s); el.click(); }", selector);
      if (loaded) {
        clicked.catch(() => undefined);
        await loaded;
      } else await clicked;
    },
    async setFiles(selector, paths) {
      await attach();
      const { root } = await send<{ root: { nodeId: number } }>("DOM.getDocument", { depth: 0 });
      const { nodeId } = await send<{ nodeId: number }>("DOM.querySelector", { nodeId: root.nodeId, selector });
      if (!nodeId) throw new Error(`No file input ${selector}`);
      await send("DOM.setFileInputFiles", { nodeId, files: paths });
      await evaluate<void>("(s) => document.querySelector(s).dispatchEvent(new Event('change', { bubbles: true }))", selector);
    },
    async savePdf() {
      return new Uint8Array(await wc.printToPDF({ printBackground: true, preferCSSPageSize: true }));
    },
    takeDialogs() {
      return dialogs.splice(0);
    },
    async screenshot() {
      await attach();
      // A hidden window may never paint a new frame for the control channel; then ask the window itself.
      const viaChannel = send<{ data: string }>("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }).then((r) => Buffer.from(r.data, "base64"));
      const timeout = new Promise<undefined>((r) => setTimeout(() => r(undefined), 4000));
      const png = (await Promise.race([viaChannel.catch(() => undefined), timeout])) ?? (await wc.capturePage()).toPNG();
      return new Uint8Array(png);
    },
  };
}
