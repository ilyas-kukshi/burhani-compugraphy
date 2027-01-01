import { BrowserWindow, session as electronSession } from "electron";
import { completeHandOff, openService, paths, portalStatus, REAL_PORTAL, sel, type PortalPage, type PortalUrls } from "@bc/automation";
import type { PortalState } from "@bc/contracts";
import { electronPage } from "./electronPage.js";


/** The portal login; the payment window's tabs (spec 0016) share it. */
export const PARTITION = "persist:aaple-sarkar";
const RECHECK_MS = 5 * 60 * 1000;

/**
 * The portal window: a browser window inside the app with its own saved login (cookies stay on this
 * computer, never sent to our server). Hidden while submitting; shown to log in or when the operator
 * wants to watch. Closing it only hides it.
 */
export class PortalWindow {
  readonly urls: PortalUrls;
  private win: BrowserWindow | undefined;
  private pageCache: PortalPage | undefined;
  private reader: { win: BrowserWindow; page: PortalPage } | undefined;
  private state: PortalState = "checking";
  private listeners = new Set<(state: PortalState) => void>();
  private loginWatch: ReturnType<typeof setInterval> | undefined;
  private loginOpening = false;
  private recheck: ReturnType<typeof setInterval> | undefined;
  private checking: Promise<PortalState> | undefined;
  /** Bumped by login and logout, so a check that started before them can't overwrite what they found. */
  private generation = 0;
  /** True while a run (or Refresh lists) is driving the window: no status checks then. */
  busy = false;
  quitting = false;

  constructor(urls?: PortalUrls) {
    this.urls = urls ?? REAL_PORTAL;
  }

  get status() {
    return this.state;
  }

  get visible() {
    return Boolean(this.win?.isVisible());
  }

  /** The window is open for the operator to log in, until they have or they close it. */
  get loggingIn() {
    return this.loginOpening || Boolean(this.loginWatch);
  }

  private closedListeners = new Set<() => void>();

  /** The operator closed the portal window (it hides; the login stays). */
  onClosedByOperator(listener: () => void) {
    this.closedListeners.add(listener);
    return () => this.closedListeners.delete(listener);
  }

  onStatus(listener: (state: PortalState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(state: PortalState) {
    if (state === this.state) return;
    this.state = state;
    this.listeners.forEach((l) => l(state));
  }

  window(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BrowserWindow({
      width: 1200,
      height: 860,
      show: false,
      title: "Aaple Sarkar",
      webPreferences: { partition: PARTITION, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    // The portal opens the gazette site in a new tab, often as a blank tab first that it points at the
    // gazette address once its request returns (or a form posted into it). Let that tab open, hidden,
    // in the same login, and bring the gazette page back into this window as soon as it arrives.
    win.webContents.setWindowOpenHandler(() => ({
      action: "allow",
      overrideBrowserWindowOptions: {
        show: false,
        webPreferences: { partition: PARTITION, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
      },
    }));
    win.webContents.on("did-create-window", (child) => this.adoptTab(child));
    win.on("close", (e) => {
      if (this.quitting) return;
      e.preventDefault();
      win.hide();
      this.stopLoginWatch();
      this.closedListeners.forEach((l) => l());
      void this.check();
    });
    this.win = win;
    this.pageCache = electronPage(win.webContents);
    return win;
  }

  /** A tab the portal opened: once it reaches the gazette site, its page moves into the portal window. */
  private adoptTab(child: BrowserWindow) {
    const giveUp = setTimeout(() => !child.isDestroyed() && child.destroy(), 120_000);
    const arrived = (_e: unknown, url: string) => {
      if (!url.startsWith(this.urls.gazette)) return;
      clearTimeout(giveUp);
      // The gazette site set its login cookie while this tab loaded; the same address works in the portal window.
      void this.win?.loadURL(url).catch(() => undefined);
      if (!child.isDestroyed()) child.destroy();
    };
    child.webContents.on("did-navigate", arrived);
    child.webContents.on("did-redirect-navigation", arrived);
    child.on("closed", () => clearTimeout(giveUp));
  }

  /**
   * A second hidden window with the same login, for reading the portal's list and receipts while the
   * portal window shows something the operator is using (the payment QR).
   */
  readerPage(): PortalPage {
    if (this.reader && !this.reader.win.isDestroyed()) return this.reader.page;
    const win = new BrowserWindow({
      show: false,
      webPreferences: { partition: PARTITION, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    this.reader = { win, page: electronPage(win.webContents) };
    return this.reader.page;
  }

  page(): PortalPage {
    this.window();
    return this.pageCache!;
  }

  /** Asks the portal (not a guess). Skipped while the window is being used. */
  check(): Promise<PortalState> {
    if (this.busy || this.loginWatch) return Promise.resolve(this.state);
    this.checking ??= (async () => {
      const started = this.generation;
      this.set("checking");
      const status = await portalStatus(this.page(), this.urls);
      if (started === this.generation) this.set(status);
      return this.state;
    })().finally(() => (this.checking = undefined));
    return this.checking;
  }

  startRechecks() {
    this.recheck ??= setInterval(() => void this.check(), RECHECK_MS);
  }

  /** Shows Aaple Sarkar for the operator to log in; notices the login, opens the service, and hides itself. */
  async login(): Promise<void> {
    this.loginOpening = true;
    try {
      await this.openLogin();
    } finally {
      this.loginOpening = false;
    }
  }

  private async openLogin(): Promise<void> {
    this.generation++;
    // A check in progress uses the same window: let it finish before showing the login page.
    await this.checking?.catch(() => undefined);
    const win = this.window();
    win.show();
    win.focus();
    if (this.state !== "needs_service") {
      // Still logged in to Aaple Sarkar (only the gazette side lapsed)? Then don't load the login page, which
      // would end that login (fix of 21 Dec 2026): the watch below opens the service from the home page.
      await win.loadURL(this.urls.aapleSarkar + paths.aapleHome).catch(() => undefined);
      const inside = await this.page()
        .evaluate<boolean>("(s) => !!document.querySelector(s)", sel.aapleLoggedIn)
        .catch(() => false);
      if (!inside) await win.loadURL(this.urls.aapleSarkar + paths.aapleLogin).catch(() => undefined);
    }
    this.stopLoginWatch();
    this.triedService = false;
    this.loginWatch = setInterval(() => void this.watchLogin(), 2000);
  }

  private watching = false;
  /** The app opens the service once per login; if that fails, the operator's own clicks are left alone. */
  private triedService = false;
  private async watchLogin() {
    if (this.watching) return;
    this.watching = true;
    try {
      const page = this.page();
      const url = await page.url();
      // The operator opened the service themselves: any gazette page means the hand-off happened.
      if (url.startsWith(this.urls.gazette)) {
        if (await completeHandOff(page, this.urls).catch(() => false)) return this.loggedIn();
        return;
      }
      if (!url.startsWith(this.urls.aapleSarkar)) return;
      const inside = await page.evaluate<boolean>("(s) => !!document.querySelector(s)", sel.aapleLoggedIn).catch(() => false);
      if (!inside || this.triedService) return;
      this.triedService = true;
      if (await openService(page, this.urls).catch(() => false)) return this.loggedIn();
      this.set("needs_service");
      // Back to the home page, where the operator can open the service from the menus.
      await page.goto(this.urls.aapleSarkar + paths.aapleHome).catch(() => undefined);
    } finally {
      this.watching = false;
    }
  }

  private loggedIn() {
    this.generation++;
    this.stopLoginWatch();
    this.set("ready");
    this.win?.hide();
  }

  private stopLoginWatch() {
    if (this.loginWatch) clearInterval(this.loginWatch);
    this.loginWatch = undefined;
  }

  /** Ends the portal login on this computer (its cookies are cleared). */
  async logout(): Promise<void> {
    this.generation++;
    await electronSession.fromPartition(PARTITION).clearStorageData();
    this.set("logged_out");
  }

  show() {
    this.window().show();
  }

  hide() {
    this.win?.hide();
  }

  /** Resolves once the portal is ready again (after the operator logs in). */
  whenReady(): Promise<void> {
    if (this.state === "ready") return Promise.resolve();
    return new Promise((resolve) => {
      const stop = this.onStatus((s) => {
        if (s === "ready") {
          stop();
          resolve();
        }
      });
    });
  }

  destroy() {
    this.quitting = true;
    this.stopLoginWatch();
    if (this.recheck) clearInterval(this.recheck);
    this.win?.destroy();
    this.reader?.win.destroy();
  }
}
