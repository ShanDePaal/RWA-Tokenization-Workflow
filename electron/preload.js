const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("rwa", {
  saveConfig: (data) => ipcRenderer.invoke("save-config", data),
});
