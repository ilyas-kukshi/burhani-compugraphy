import { BrowserWindow } from "electron";
import { DGPS_SERVICE_CHANGE_IN_NAME, DGPS_STATUS_URL } from "@bc/core";

/**
 * View on DGPS (spec 0012): DGPS's own status page in a window, with Change In Name chosen, the
 * application ID typed and Search pressed, so the operator sees the official page and can print it.
 */
export function viewOnDgps(applicationId: string): void {
  if (!/^\d{10,30}$/.test(applicationId)) return;
  const win = new BrowserWindow({ width: 1100, height: 800, title: "DGPS: Check Application Status", webPreferences: { partition: "persist:dgps", sandbox: true } });
  win.setMenuBarVisibility(false);
  let searched = false;
  win.webContents.on("did-finish-load", () => {
    if (searched) return; // the result page loads after the search: leave it for the operator
    searched = true;
    void win.webContents.executeJavaScript(
      `(() => {
        const s = document.getElementById("ddlServiceName"), t = document.getElementById("txtApplicant"), b = document.getElementById("btnSearch");
        if (!s || !t || !b) return false;
        s.value = ${JSON.stringify(DGPS_SERVICE_CHANGE_IN_NAME)}; t.value = ${JSON.stringify(applicationId)}; b.click(); return true;
      })()`,
    );
  });
  void win.loadURL(DGPS_STATUS_URL);
}
