import { contextBridge, ipcRenderer } from "electron";
import { CHANNELS, type DesktopBridge } from "./bridge.js";

/** Subscribes to a main-process event; returns a function that stops listening. */
function on<A extends unknown[]>(channel: string, listener: (...args: A) => void) {
  const handler = (_event: unknown, ...args: unknown[]) => listener(...(args as A));
  ipcRenderer.on(channel, handler);
  return () => void ipcRenderer.removeListener(channel, handler);
}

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
    linkedFolders: () => ipcRenderer.invoke(CHANNELS.linkedFolders),
    onChange: (listener) => {
      const handler = (_event: unknown, id: string) => listener(id);
      ipcRenderer.on(CHANNELS.changed, handler);
      return () => ipcRenderer.removeListener(CHANNELS.changed, handler);
    },
  },
  updates: {
    state: () => ipcRenderer.invoke(CHANNELS.updatesState),
    onState: (listener) => on(CHANNELS.updatesChanged, listener),
    check: () => ipcRenderer.invoke(CHANNELS.updatesCheck),
    restart: () => ipcRenderer.invoke(CHANNELS.updatesRestart),
  },
  portal: {
    status: () => ipcRenderer.invoke(CHANNELS.portalStatus),
    recheck: () => ipcRenderer.invoke(CHANNELS.portalRecheck),
    onStatus: (listener) => on(CHANNELS.portalStatusChanged, listener),
    login: () => ipcRenderer.invoke(CHANNELS.portalLogin),
    logout: () => ipcRenderer.invoke(CHANNELS.portalLogout),
    show: () => ipcRenderer.invoke(CHANNELS.portalShow),
    hide: () => ipcRenderer.invoke(CHANNELS.portalHide),
    submit: (batchId, ids) => ipcRenderer.invoke(CHANNELS.portalSubmit, batchId, ids),
    stop: () => ipcRenderer.invoke(CHANNELS.portalStop),
    run: () => ipcRenderer.invoke(CHANNELS.portalRun),
    onRun: (listener) => on(CHANNELS.portalRunChanged, listener),
    interrupted: () => ipcRenderer.invoke(CHANNELS.portalInterrupted),
    continueInterrupted: () => ipcRenderer.invoke(CHANNELS.portalContinue),
    dropInterrupted: () => ipcRenderer.invoke(CHANNELS.portalDrop),
    journal: (id) => ipcRenderer.invoke(CHANNELS.portalJournal, id),
    openSaved: (id) => ipcRenderer.invoke(CHANNELS.portalOpenSaved, id),
    openHistory: () => ipcRenderer.invoke(CHANNELS.portalHistory),
    refreshLists: () => ipcRenderer.invoke(CHANNELS.portalRefresh),
    onRefreshProgress: (listener) => on(CHANNELS.portalRefreshProgress, listener),
    liveLists: () => ipcRenderer.invoke(CHANNELS.portalLiveLists),
    pay: (ids) => ipcRenderer.invoke(CHANNELS.payStart, ids),
    payment: () => ipcRenderer.invoke(CHANNELS.payState),
    onPayment: (listener) => on(CHANNELS.payChanged, listener),
    selectPayTab: (id) => ipcRenderer.invoke(CHANNELS.paySelect, id),
    paidCheck: (id) => ipcRenderer.invoke(CHANNELS.payCheck, id),
    newQr: (id) => ipcRenderer.invoke(CHANNELS.payNewQr, id),
    printPayTab: (id) => ipcRenderer.invoke(CHANNELS.payPrint, id),
    printPayReceipt: (id) => ipcRenderer.invoke(CHANNELS.payPrintReceipt, id),
    closePayTab: (id) => ipcRenderer.invoke(CHANNELS.payCloseTab, id),
    showPayments: () => ipcRenderer.invoke(CHANNELS.payShow),
    cancelPayment: () => ipcRenderer.invoke(CHANNELS.payCancel),
    payStripHeight: (px) => ipcRenderer.send(CHANNELS.payStripHeight, px),
    checkPayments: () => ipcRenderer.invoke(CHANNELS.payCheckAll),
    openReceipt: (id, applicationId) => ipcRenderer.invoke(CHANNELS.payReceipt, id, applicationId),
    checkDgps: () => ipcRenderer.invoke(CHANNELS.dgpsCheck),
    viewOnDgps: (applicationId) => ipcRenderer.invoke(CHANNELS.dgpsView, applicationId),
    gazetteIssue: (applicationId) => ipcRenderer.invoke(CHANNELS.gazetteIssue, applicationId),
    gazetteChooseFolder: () => ipcRenderer.invoke(CHANNELS.gazetteChooseFolder),
    gazetteSave: (folder, files) => ipcRenderer.invoke(CHANNELS.gazetteSave, folder, files),
    gazetteShow: (folder) => ipcRenderer.invoke(CHANNELS.gazetteShow, folder),
    approvalPage: (applicationId, registrationNumber) => ipcRenderer.invoke(CHANNELS.approvalPage, applicationId, registrationNumber),
    approvalSave: (folder, files, combined) => ipcRenderer.invoke(CHANNELS.approvalSave, folder, files, combined),
  },
};

contextBridge.exposeInMainWorld("desktop", bridge);
