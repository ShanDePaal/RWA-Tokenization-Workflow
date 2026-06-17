// Electron desktop wrapper for the RWA Tokenization Workflow.
//
// Runs the bundled Next "standalone" server using Electron's own Node (so end
// users need nothing installed), shows a first-run setup screen to collect the
// user's own Anthropic API key, then opens the dashboard — auto-logged-in.

const { app, BrowserWindow, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

const isDev = !app.isPackaged;
const CONFIG_PATH = path.join(app.getPath("userData"), "config.json");
// Standalone server location: repo/.next/standalone in dev, resources/standalone packaged.
const SERVER_DIR = isDev
  ? path.join(__dirname, "..", ".next", "standalone")
  : path.join(process.resourcesPath, "standalone");
const SERVER_JS = path.join(SERVER_DIR, "server.js");

let serverProc = null;
let win = null;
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

function waitForServer(p, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      http
        .get({ host: "127.0.0.1", port: p, path: "/login" }, (r) => {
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
    HOSTNAME: "127.0.0.1",
    ANTHROPIC_API_KEY: cfg.apiKey || "",
    DASHBOARD_USER: cfg.user || "admin",
    DASHBOARD_PASSWORD: cfg.password || "rwa",
    SESSION_SECRET: cfg.sessionSecret,
  };
  if (cfg.model) env.CLAUDE_MODEL = cfg.model;
  serverProc = spawn(process.execPath, [SERVER_JS], { cwd: SERVER_DIR, env, stdio: "ignore" });
  await waitForServer(port);
}

// Programmatic login so the desktop user skips the login screen. Auth still
// protects the app if the operator later shares it over a tunnel.
async function autoLogin(cfg) {
  const body = JSON.stringify({ user: cfg.user || "admin", password: cfg.password || "rwa" });
  const setCookie = await new Promise((resolve) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: "/api/auth/login", method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } },
      (r) => { r.on("data", () => {}); r.on("end", () => resolve(r.headers["set-cookie"])); }
    );
    req.on("error", () => resolve(null));
    req.write(body);
    req.end();
  });
  if (setCookie && setCookie[0]) {
    const [pair] = setCookie[0].split(";");
    const idx = pair.indexOf("=");
    await session.defaultSession.cookies.set({
      url: `http://127.0.0.1:${port}`,
      name: pair.slice(0, idx),
      value: pair.slice(idx + 1),
      httpOnly: true,
    });
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: "#0a0a0a",
    title: "RWA Tokenization Workflow",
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
  await autoLogin(cfg);
  if (!win) createWindow();
  win.loadURL(`http://127.0.0.1:${port}/dashboard`);
}

// onboarding form submits here
ipcMain.handle("save-config", async (_e, data) => {
  const cfg = loadConfig();
  cfg.apiKey = (data.apiKey || "").trim();
  cfg.user = "admin";
  cfg.password = (data.password || "rwa").trim() || "rwa";
  if (!cfg.sessionSecret) cfg.sessionSecret = crypto.randomBytes(32).toString("hex");
  saveConfig(cfg);
  await launchApp(cfg);
  return { ok: true };
});

app.whenReady().then(async () => {
  const cfg = loadConfig();
  if (!cfg.sessionSecret) {
    cfg.sessionSecret = crypto.randomBytes(32).toString("hex");
    saveConfig(cfg);
  }
  if (!cfg.apiKey) {
    showOnboarding();
  } else {
    win = createWindow();
    win.loadFile(path.join(__dirname, "loading.html"));
    try {
      await launchApp(cfg);
    } catch {
      win.loadFile(path.join(__dirname, "onboarding.html"));
    }
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else app.on("second-instance", () => { if (win) { win.show(); win.focus(); } });

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { if (serverProc) serverProc.kill(); });
