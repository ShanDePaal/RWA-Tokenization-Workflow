const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("rwa", {
  saveConfig: (data) => ipcRenderer.invoke("save-config", data),
  getVersion: () => ipcRenderer.invoke("app-version"),
  checkForUpdates: () => ipcRenderer.invoke("check-updates"),
  saveFile: (defaultName, content) => ipcRenderer.invoke("save-file", { defaultName, content }),
  openBuildRoom: () => ipcRenderer.invoke("open-buildroom"),
});
