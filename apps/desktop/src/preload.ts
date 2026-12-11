import { contextBridge, ipcRenderer } from "electron";
import { CHANNELS, type DesktopBridge } from "./bridge.js";

/** Exposes the small, fixed set of calls in DesktopBridge; the screens get nothing else from Node. */
const bridge: DesktopBridge = {
  backendUrl: ipcRenderer.sendSync(CHANNELS.backendUrl) as string,
  token: () => ipcRenderer.invoke(CHANNELS.token),
  saveToken: (token) => ipcRenderer.invoke(CHANNELS.saveToken, token),
  signIn: () => ipcRenderer.invoke(CHANNELS.signIn),
  documents: {
    view: (id) => ipcRenderer.invoke(CHANNELS.view, id),
    link: (id) => ipcRenderer.invoke(CHANNELS.link, id),
    openFolder: (id) => ipcRenderer.invoke(CHANNELS.openFolder, id),
    viewPrepared: (id, slot) => ipcRenderer.invoke(CHANNELS.viewPrepared, id, slot),
    signatureImage: (id, box) => ipcRenderer.invoke(CHANNELS.signatureImage, id, box),
    linkedHere: () => ipcRenderer.invoke(CHANNELS.linkedHere),
    onChange: (listener) => {
      const handler = (_event: unknown, id: string) => listener(id);
      ipcRenderer.on(CHANNELS.changed, handler);
      return () => ipcRenderer.removeListener(CHANNELS.changed, handler);
    },
  },
};

contextBridge.exposeInMainWorld("desktop", bridge);
