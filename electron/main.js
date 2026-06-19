// Electron desktop wrapper for TokenForge.
//
// Runs the bundled Next "standalone" server using Electron's own Node (so end
// users need nothing installed), shows a first-run setup screen to collect the
// user's own Anthropic API key, then opens the dashboard.

const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { autoUpdater } = require("electron-updater");

const isDev = !app.isPackaged;
const CONFIG_PATH = path.join(app.getPath("userData"), "config.json");

// Small launch log (kept with the app's data) for support/debugging.
const LOG = path.join(app.getPath("userData"), "launch.log");
function log(msg) {
  try { fs.appendFileSync(LOG, `[${new Date().toISOString()}] ${msg}\n`); } catch { /* ignore */ }
}
// Standalone server location: repo/.next/standalone in dev, resources/standalone packaged.
const SERVER_DIR = isDev
  ? path.join(__dirname, "..", ".next", "standalone")
  : path.join(process.resourcesPath, "standalone");
const SERVER_JS = path.join(SERVER_DIR, "server.js");

let serverProc = null;
let win = null;
let buildRoomWin = null;
let replayWin = null;
let port = 0;

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}
function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
}

function freePort() {
  return new Promise((res) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
}

function waitForServer(p, timeoutMs = 90000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      http
        .get({ host: "127.0.0.1", port: p, path: "/" }, (r) => {
          r.destroy();
          resolve();
        })
        .on("error", () => {
          if (Date.now() - start > timeoutMs) reject(new Error("server timeout"));
          else setTimeout(tick, 300);
        });
    };
    tick();
  });
}

async function startServer(cfg) {
  port = await freePort();
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    PORT: String(port),
    HOSTNAME: "127.0.0.1", // local only
    ANTHROPIC_API_KEY: cfg.apiKey || "",
    APP_VERSION: app.getVersion(),
    // stable writable folder that survives app updates — holds run checkpoints,
    // deal inputs, and uploaded documents
    DATA_DIR: path.join(app.getPath("userData"), "data"),
  };
  if (cfg.model) env.CLAUDE_MODEL = cfg.model;
  serverProc = spawn(process.execPath, [SERVER_JS], { cwd: SERVER_DIR, env, stdio: "ignore" });
  await waitForServer(port);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: "#0a0a0a",
    title: "TokenForge",
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  // open external links in the real browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });
  return win;
}

function showOnboarding() {
  win = createWindow();
  win.loadFile(path.join(__dirname, "onboarding.html"));
}

async function launchApp(cfg) {
  await startServer(cfg);
  if (!win) createWindow();
  win.loadURL(`http://127.0.0.1:${port}/dashboard`);
}

// --- Auto-update (from GitHub Releases) ---
autoUpdater.autoDownload = true;
autoUpdater.on("update-downloaded", (info) => {
  dialog
    .showMessageBox(win, {
      type: "info",
      title: "Update ready",
      message: `TokenForge ${info.version} has been downloaded.`,
      detail: "Restart now to install it?",
      buttons: ["Restart", "Later"],
      defaultId: 0,
    })
    .then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
});

function checkForUpdates(interactive) {
  if (isDev) {
    if (interactive) dialog.showMessageBox(win, { message: "Updates are only checked in the installed app." });
    return;
  }
  autoUpdater.checkForUpdates().then((r) => {
    if (interactive && (!r || r.updateInfo.version === app.getVersion())) {
      dialog.showMessageBox(win, { message: `You're on the latest version (${app.getVersion()}).` });
    }
  }).catch(() => {
    if (interactive) dialog.showMessageBox(win, { message: "Could not check for updates right now." });
  });
}

// onboarding form submits here
ipcMain.handle("save-config", async (_e, data) => {
  const cfg = loadConfig();
  cfg.apiKey = (data.apiKey || "").trim();
  saveConfig(cfg);
  await launchApp(cfg);
  return { ok: true };
});

ipcMain.handle("app-version", () => app.getVersion());
ipcMain.handle("check-updates", () => { checkForUpdates(true); return { ok: true }; });

// Open the Build Room in its own window (view-only live feed). Reuses the running
// local server, so there's no second engine. Focuses the existing window if open.
ipcMain.handle("open-buildroom", () => {
  if (buildRoomWin && !buildRoomWin.isDestroyed()) {
    buildRoomWin.show();
    buildRoomWin.focus();
    return { ok: true };
  }
  if (!port) return { ok: false, error: "server not ready" };
  buildRoomWin = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: "#000000",
    title: "TokenForge — Build Room",
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  buildRoomWin.on("closed", () => { buildRoomWin = null; });
  buildRoomWin.loadURL(`http://127.0.0.1:${port}/buildroom`);
  return { ok: true };
});

// Open the Replay window — animates a saved completed run, no API calls.
ipcMain.handle("open-replay", () => {
  if (replayWin && !replayWin.isDestroyed()) {
    replayWin.show();
    replayWin.focus();
    replayWin.reload(); // re-pull the latest saved snapshot
    return { ok: true };
  }
  if (!port) return { ok: false, error: "server not ready" };
  replayWin = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: "#000000",
    title: "TokenForge — Replay",
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  replayWin.on("closed", () => { replayWin = null; });
  replayWin.loadURL(`http://127.0.0.1:${port}/replay`);
  return { ok: true };
});

// Save the exported run report to a location the user picks.
ipcMain.handle("save-file", async (_e, { defaultName, content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: "Save run report",
    defaultPath: path.join(app.getPath("documents"), defaultName || "tokenforge-run.md"),
    filters: [
      { name: "Markdown", extensions: ["md"] },
      { name: "Text", extensions: ["txt"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(filePath, content);
    shell.showItemInFolder(filePath);
    return { ok: true, path: filePath };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Save the final report PDF — binary, so decode the base64 to a Buffer.
ipcMain.handle("save-pdf", async (_e, { defaultName, base64 }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: "Save report",
    defaultPath: path.join(app.getPath("documents"), defaultName || "tokenforge-report.pdf"),
    filters: [
      { name: "PDF", extensions: ["pdf"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(filePath, Buffer.from(base64, "base64"));
    shell.showItemInFolder(filePath);
    return { ok: true, path: filePath };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Save the export package (.zip) — binary, so decode the base64 to a Buffer.
ipcMain.handle("save-zip", async (_e, { defaultName, base64 }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: "Save handover package",
    defaultPath: path.join(app.getPath("documents"), defaultName || "tokenforge-package.zip"),
    filters: [
      { name: "Zip archive", extensions: ["zip"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(filePath, Buffer.from(base64, "base64"));
    shell.showItemInFolder(filePath);
    return { ok: true, path: filePath };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

app.whenReady().then(async () => {
  const cfg = loadConfig();
  log(`launch packaged=${app.isPackaged} name=${app.getName()} userData=${app.getPath("userData")} config=${CONFIG_PATH} exists=${fs.existsSync(CONFIG_PATH)} keyLen=${(cfg.apiKey || "").length} serverJs=${SERVER_JS} serverExists=${fs.existsSync(SERVER_JS)}`);
  if (!cfg.apiKey) {
    log("branch=onboarding (no key)");
    // genuinely first run — no saved key
    showOnboarding();
  } else {
    log("branch=launchApp (key found)");
    // We HAVE a saved key. A startup failure here is NOT a missing key, so we
    // retry rather than dropping the user back to the setup screen.
    win = createWindow();
    win.loadFile(path.join(__dirname, "loading.html"));
    let started = false;
    for (let i = 0; i < 3 && !started; i++) {
      try {
        await launchApp(cfg);
        started = true;
        log(`launchApp ok (attempt ${i + 1})`);
      } catch (e) {
        log(`launchApp FAILED (attempt ${i + 1}): ${String(e).slice(0, 200)}`);
        if (serverProc) { try { serverProc.kill(); } catch { /* ignore */ } serverProc = null; }
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    if (!started) {
      await dialog.showMessageBox(win, {
        type: "error",
        title: "TokenForge",
        message: "Couldn't start the local engine.",
        detail: "Your settings are saved. Please close and reopen TokenForge. If it keeps happening, restart your computer.",
        buttons: ["OK"],
      });
    }
  }
  // background update check shortly after launch
  setTimeout(() => checkForUpdates(false), 4000);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else app.on("second-instance", () => { if (win) { win.show(); win.focus(); } });

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { if (serverProc) serverProc.kill(); });
