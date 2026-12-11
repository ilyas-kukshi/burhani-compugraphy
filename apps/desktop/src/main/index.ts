import { join } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from "electron";
import { HttpApiClient } from "@bc/api-client";
import type { SignatureBox, SlotId } from "@bc/contracts";
import { CHANNELS } from "../bridge.js";
import { signInThroughBrowser, TokenStore } from "./auth.js";
import { FolderKeeper } from "./documents.js";
import { LinkStore } from "./links.js";

/**
 * The desktop app's main process (spec 0004): the window, signing in, and local folders.
 * `--smoke-test` opens the window, waits for the screens to load, and quits (used by CI).
 */
const BACKEND = process.env.BC_BACKEND_URL ?? "https://burhani-compugraphy.vercel.app";
const smokeTest = process.argv.includes("--smoke-test");

if (!app.requestSingleInstanceLock()) app.quit();

let window: BrowserWindow | undefined;
let api: HttpApiClient | undefined;

const data = () => app.getPath("userData");
const tokens = () =>
  new TokenStore(join(data(), "sign-in"), {
    encrypt: (t) => (safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(t) : Buffer.from(t)),
    decrypt: (b) => (safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString()),
  });

function clientFor(token: string | undefined) {
  api = token ? new HttpApiClient({ baseUrl: BACKEND, auth: "token", token }) : undefined;
  return api;
}

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    title: "Burhani Compugraphy",
    backgroundColor: "#F6F7F9",
    show: !smokeTest,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // Links open in the person's browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });
  void window.loadFile(join(__dirname, "dist/renderer/index.html"));
  if (smokeTest) {
    window.webContents.once("did-finish-load", () => {
      // The screens and the native image library both load.
      void import("sharp").then(
        () => {
          console.log("SMOKE OK");
          app.exit(0);
        },
        (e: unknown) => {
          console.error("SMOKE FAILED: sharp", e);
          app.exit(1);
        },
      );
    });
    window.webContents.once("did-fail-load", (_e, code, description) => {
      console.error("SMOKE FAILED:", code, description);
      app.exit(1);
    });
  }
}

app.whenReady().then(async () => {
  const links = new LinkStore(join(data(), "links.json"));
  const keeper = new FolderKeeper(links, () => api, join(data(), "prepared"), (id) => window?.webContents.send(CHANNELS.changed, id));
  clientFor(await tokens().load());

  ipcMain.on(CHANNELS.backendUrl, (event) => {
    event.returnValue = BACKEND;
  });
  ipcMain.handle(CHANNELS.token, () => tokens().load());
  ipcMain.handle(CHANNELS.saveToken, async (_e, token: string | undefined) => {
    await tokens().save(token);
    clientFor(token);
    if (!token) keeper.stop();
  });
  ipcMain.handle(CHANNELS.signIn, async () => {
    let token: string | undefined;
    const signIn = new HttpApiClient({ baseUrl: BACKEND, auth: "token", onToken: (t) => (token = t) });
    await signInThroughBrowser({ websiteUrl: BACKEND, openExternal: (url) => shell.openExternal(url), api: signIn });
    if (!token) throw new Error("Signing in didn't finish. Try again.");
    await tokens().save(token);
    clientFor(token);
    window?.focus();
    void keeper.start();
    return token;
  });
  ipcMain.handle(CHANNELS.view, (_e, id: string) => keeper.view(id));
  ipcMain.handle(CHANNELS.link, async (_e, id: string) => {
    const current = await keeper.folderOf(id);
    const picked = await dialog.showOpenDialog(window!, {
      title: "Choose this applicant's documents folder",
      properties: ["openDirectory"],
      ...(current ? { defaultPath: current } : {}),
    });
    return picked.canceled || !picked.filePaths[0] ? undefined : keeper.link(id, picked.filePaths[0]);
  });
  ipcMain.handle(CHANNELS.openFolder, async (_e, id: string) => {
    const folder = await keeper.folderOf(id);
    if (folder) await shell.openPath(folder);
  });
  ipcMain.handle(CHANNELS.viewPrepared, async (_e, id: string, slot: SlotId) => {
    const path = keeper.preparedPath(id, slot);
    if (path) await shell.openPath(path);
  });
  ipcMain.handle(CHANNELS.signatureImage, (_e, id: string, box: SignatureBox) => keeper.signatureImage(id, box));
  ipcMain.handle(CHANNELS.linkedHere, async () => Object.keys(await links.all()));

  createWindow();
  if (api) void keeper.start();
});

app.on("second-instance", () => {
  if (window?.isMinimized()) window.restore();
  window?.focus();
});
app.on("window-all-closed", () => app.quit());
