import { BaseWindow, BrowserWindow, WebContentsView, type WebContents } from "electron";
import type { PortalPage } from "@bc/automation";

/** Something run in a page before it's printed. */
export type Prepare = (page: Pick<PortalPage, "evaluate">) => Promise<unknown>;
const pageOf = (wc: WebContents): Pick<PortalPage, "evaluate"> => ({
  evaluate: async <T>(fn: string, arg?: unknown) => (await wc.executeJavaScript(`(${fn})(${JSON.stringify(arg ?? null)})`)) as T,
});

/**
 * The payment window (spec 0016): a strip of tabs along the top (the app's own page) and, below it, one
 * browser view per applicant on the portal login. Only the chosen tab's view shows. Closing the window
 * closes every tab; nothing is paid by closing.
 */
export class PaymentWindow {
  private win: BaseWindow | undefined;
  private strip: WebContentsView | undefined;
  private stripHeight = 96;
  private readonly views = new Map<string, WebContentsView>();
  private shown: string | undefined;

  constructor(
    private readonly options: {
      /** The strip page (dist/renderer/pay.html) and the app's preload. */
      page: string;
      preload: string;
      /** The portal login's partition, shared with the portal window. */
      partition: string;
      /** The operator closed the window. */
      onClosed: () => void;
    },
  ) {}

  get isOpen() {
    return Boolean(this.win && !this.win.isDestroyed());
  }

  /** Opens the window (or brings it forward). */
  show() {
    const win = this.window();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  /** The browser page for this applicant's tab, made if needed. */
  tab(applicantId: string): WebContents {
    const known = this.views.get(applicantId);
    if (known && !known.webContents.isDestroyed()) return known.webContents;
    const win = this.window();
    const view = new WebContentsView({
      webPreferences: { partition: this.options.partition, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    view.setBackgroundColor("#ffffff");
    keepInTab(view.webContents, this.options.partition);
    view.setVisible(false);
    win.contentView.addChildView(view);
    this.views.set(applicantId, view);
    this.layout();
    return view.webContents;
  }

  /** Shows this tab's page. */
  select(applicantId: string) {
    this.shown = applicantId;
    for (const [id, view] of this.views) view.setVisible(id === applicantId);
    this.layout();
  }

  /** Closes one tab. */
  close(applicantId: string) {
    const view = this.views.get(applicantId);
    if (!view) return;
    this.views.delete(applicantId);
    this.win?.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
    if (this.shown === applicantId) this.shown = undefined;
  }

  /** Closes the window and every tab (without telling onClosed: the app asked for it). */
  closeAll() {
    const win = this.win;
    this.win = undefined;
    this.destroyViews();
    if (win && !win.isDestroyed()) win.destroy();
  }

  /** Tells the strip page about a change. */
  send(channel: string, ...args: unknown[]) {
    if (this.strip && !this.strip.webContents.isDestroyed()) this.strip.webContents.send(channel, ...args);
  }

  setStripHeight(px: number) {
    if (!Number.isFinite(px) || px < 40 || px > 400) return;
    this.stripHeight = px;
    this.layout();
  }

  /** Prints the page shown in a tab, with the system's print dialog. `prepare` can change how it prints. */
  async print(applicantId: string, prepare?: Prepare): Promise<void> {
    const view = this.views.get(applicantId);
    if (!view || view.webContents.isDestroyed()) return;
    await prepare?.(pageOf(view.webContents)).catch(() => undefined);
    return new Promise((resolve) => view.webContents.print({}, () => resolve()));
  }

  /** Opens an address in its own window on the portal login and prints it (the pay slip). */
  async printAddress(url: string, title: string, prepare?: Prepare): Promise<void> {
    const win = new BrowserWindow({
      width: 900,
      height: 1000,
      title,
      webPreferences: { partition: this.options.partition, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    keepInTab(win.webContents, this.options.partition);
    await win.loadURL(url);
    await prepare?.(pageOf(win.webContents)).catch(() => undefined);
    await new Promise<void>((resolve) => win.webContents.print({}, () => resolve()));
  }

  private window(): BaseWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BaseWindow({ width: 1200, height: 900, minWidth: 800, minHeight: 600, title: "Payments", show: false, backgroundColor: "#F6F7F9" });
    const strip = new WebContentsView({ webPreferences: { preload: this.options.preload, contextIsolation: true, sandbox: true, nodeIntegration: false } });
    strip.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    strip.webContents.on("will-navigate", (e) => e.preventDefault());
    win.contentView.addChildView(strip);
    void strip.webContents.loadFile(this.options.page);
    win.on("resize", () => this.layout());
    win.on("closed", () => {
      if (this.win !== win) return; // closed by closeAll
      this.win = undefined;
      this.destroyViews();
      this.options.onClosed();
    });
    this.win = win;
    this.strip = strip;
    this.layout();
    return win;
  }

  private layout() {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    const { width, height } = win.getContentBounds();
    this.strip?.setBounds({ x: 0, y: 0, width, height: this.stripHeight });
    const below = { x: 0, y: this.stripHeight, width, height: Math.max(0, height - this.stripHeight) };
    for (const view of this.views.values()) view.setBounds(below);
  }

  private destroyViews() {
    for (const view of this.views.values()) if (!view.webContents.isDestroyed()) view.webContents.close();
    this.views.clear();
    if (this.strip && !this.strip.webContents.isDestroyed()) this.strip.webContents.close();
    this.strip = undefined;
    this.shown = undefined;
  }
}

/**
 * Pages the portal or the payment site open in a new tab stay in this one: the new tab opens hidden on the
 * same login and, as soon as it has an address, that address loads here instead.
 */
function keepInTab(wc: WebContents, partition: string) {
  wc.setWindowOpenHandler(({ url }) => {
    if (url && url !== "about:blank") {
      void wc.loadURL(url).catch(() => undefined);
      return { action: "deny" };
    }
    return {
      action: "allow",
      overrideBrowserWindowOptions: { show: false, webPreferences: { partition, contextIsolation: true, sandbox: true, nodeIntegration: false } },
    };
  });
  wc.on("did-create-window", (child) => {
    const giveUp = setTimeout(() => !child.isDestroyed() && child.destroy(), 120_000);
    const arrived = (_e: unknown, url: string) => {
      if (!/^https?:/.test(url)) return;
      clearTimeout(giveUp);
      void wc.loadURL(url).catch(() => undefined);
      if (!child.isDestroyed()) child.destroy();
    };
    child.webContents.on("did-navigate", arrived);
    child.webContents.on("did-redirect-navigation", arrived);
    child.on("closed", () => clearTimeout(giveUp));
  });
}
