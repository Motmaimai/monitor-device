// All of the Node.js APIs are available in the preload process.
// It has the same sandbox as a Chrome extension.
const {
  contextBridge,
  ipcRenderer,
} = require("electron");

// As an example, here we use the exposeInMainWorld API to expose the browsers
// and node versions to the main window.
// They'll be accessible at "window.versions".
process.once("loaded", () => {
  contextBridge.exposeInMainWorld("versions", process.versions);
  contextBridge.exposeInMainWorld("clientAPI", {
    requestConfig: () => ipcRenderer.invoke("get-config"),
    informationComputer: () => ipcRenderer.invoke("information-computer"),
    updateConfig: (data) => ipcRenderer.invoke("set-config", data),
    confirmPassword: (data) => ipcRenderer.invoke("confirm-password-result", data),
    onPasswordTrigger: (callback) => ipcRenderer.on('trigger-password-modal', (event, data) => callback(data)),
    checkUpdate: () => ipcRenderer.invoke('check-update'),
    onUpdateStatus: (callback) => ipcRenderer.on('update-status', (event, value) => callback(value)),
    manualSyncConfig: () => ipcRenderer.invoke("manual-sync-config"),
    restartApp: () => ipcRenderer.invoke("restart-app"),
    hideWindow: () => ipcRenderer.invoke("hide-window"),
  });
});
