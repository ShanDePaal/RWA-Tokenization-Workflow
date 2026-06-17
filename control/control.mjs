// Standalone local Control Panel for the RWA workflow.
//
// Runs independently of the main app (port 4000, localhost only) so it can turn
// the production server + Cloudflare tunnel ON and OFF from a web page — no
// terminal. Because it's a separate process it survives stopping the main app
// and can start it again.
//
// Start it with:  npm run control   (or double-click control/launch-control.vbs)
// Then open:      http://localhost:4000

import http from "node:http";
import net from "node:net";
import { exec, spawn } from "node:child_process";
import { existsSync, rmSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const APP_PORT = 3000;
const CTRL_PORT = 4000;
const TUNNEL_LOG = join(REPO, ".tunnel.log");
const CLOUDFLARED = "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe";

let building = false;

function portUp(port) {
  return new Promise((res) => {
    const s = net.connect(port, "127.0.0.1");
    s.setTimeout(800);
    s.on("connect", () => { s.destroy(); res(true); });
    s.on("timeout", () => { s.destroy(); res(false); });
    s.on("error", () => res(false));
  });
}

function tunnelUrl() {
  try {
    const m = readFileSync(TUNNEL_LOG, "utf8").match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    return m ? m[0] : null;
  } catch {
    return null;
  }
}

function killPort(port) {
  return new Promise((res) => {
    exec(`netstat -ano | findstr :${port} | findstr LISTENING`, (_e, out) => {
      const pids = new Set();
      (out || "").trim().split(/\r?\n/).forEach((l) => {
        const p = l.trim().split(/\s+/).pop();
        if (/^\d+$/.test(p)) pids.add(p);
      });
      if (!pids.size) return res();
      let n = pids.size;
      pids.forEach((pid) => exec(`taskkill /F /PID ${pid}`, () => { if (--n === 0) res(); }));
    });
  });
}

function killImage(name) {
  return new Promise((res) => exec(`taskkill /IM ${name} /F`, () => res()));
}

async function startApp() {
  if (await portUp(APP_PORT)) return; // already running
  // production server
  const next = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(APP_PORT)], {
    cwd: REPO, detached: true, stdio: "ignore", shell: false,
  });
  next.unref();
  // tunnel
  if (existsSync(TUNNEL_LOG)) rmSync(TUNNEL_LOG, { force: true });
  const cf = spawn(CLOUDFLARED, ["tunnel", "--url", `http://localhost:${APP_PORT}`, "--logfile", TUNNEL_LOG], {
    cwd: REPO, detached: true, stdio: "ignore", shell: false,
  });
  cf.unref();
}

async function stopApp() {
  await killPort(APP_PORT);
  await killImage("cloudflared.exe");
}

function rebuild() {
  return new Promise((resolve) => {
    building = true;
    const b = spawn("npm", ["run", "build"], { cwd: REPO, stdio: "ignore", shell: true });
    b.on("exit", () => { building = false; resolve(); });
  });
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>RWA Control Panel</title><style>
:root{color-scheme:dark}
body{margin:0;background:#0a0a0a;color:#ededed;font-family:system-ui,sans-serif;
display:flex;min-height:100vh;align-items:center;justify-content:center}
.card{width:380px;max-width:calc(100vw-2rem);border:1px solid #262626;background:#111;border-radius:14px;padding:24px}
h1{font-size:16px;margin:0 0 2px;font-weight:600}
.sub{font-size:12px;color:#888;margin-bottom:20px}
.row{display:flex;align-items:center;gap:8px;margin-bottom:16px}
.dot{height:9px;width:9px;border-radius:50%}
.up{background:#0cce6b}.down{background:#888}.busy{background:#f5a623}
.status{font-size:13px}
.btns{display:flex;gap:8px;margin-bottom:16px}
button{flex:1;border:1px solid #262626;background:#1a1a1a;color:#ededed;border-radius:9px;
padding:10px;font-size:13px;font-weight:500;cursor:pointer;transition:.15s}
button:hover{border-color:#333}
button.primary{background:#0070f3;border-color:#0070f3;color:#fff}
button.primary:hover{background:#3291ff}
button.danger:hover{border-color:#ff4d4f;color:#ff4d4f}
button:disabled{opacity:.5;cursor:default}
.url{font-size:12px;background:#0a0a0a;border:1px solid #262626;border-radius:9px;padding:10px;word-break:break-all}
.url a{color:#3291ff;text-decoration:none}
.muted{color:#888;font-size:11px;margin-top:14px;line-height:1.5}
</style></head><body><div class="card">
<h1>RWA Workflow — Control Panel</h1>
<div class="sub">Turn the live site on or off. No terminal needed.</div>
<div class="row"><span id="dot" class="dot down"></span><span id="status" class="status">checking…</span></div>
<div class="btns">
<button id="start" class="primary" onclick="act('start')">Start</button>
<button id="stop" class="danger" onclick="act('stop')">Stop</button>
</div>
<button id="rebuild" onclick="act('rebuild')" style="width:100%;margin-bottom:16px">Rebuild &amp; start (after code changes)</button>
<div id="urlbox" class="url" style="display:none">Live URL: <a id="url" target="_blank"></a></div>
<div class="muted">The public URL changes each time you Start (free Cloudflare quick tunnel). Keep it private — it's behind your dashboard login only.</div>
</div>
<script>
async function refresh(){
  const s = await fetch('/api/status').then(r=>r.json()).catch(()=>null);
  if(!s) return;
  const dot=document.getElementById('dot'),st=document.getElementById('status');
  const start=document.getElementById('start'),stop=document.getElementById('stop'),rb=document.getElementById('rebuild');
  const box=document.getElementById('urlbox'),url=document.getElementById('url');
  if(s.building){dot.className='dot busy';st.textContent='Building…';start.disabled=stop.disabled=rb.disabled=true;}
  else if(s.running){dot.className='dot up';st.textContent='Online';start.disabled=true;stop.disabled=false;rb.disabled=false;}
  else{dot.className='dot down';st.textContent='Offline';start.disabled=false;stop.disabled=true;rb.disabled=false;}
  if(s.url){box.style.display='block';url.textContent=s.url;url.href=s.url;}else{box.style.display='none';}
}
async function act(a){
  document.querySelectorAll('button').forEach(b=>b.disabled=true);
  await fetch('/api/'+a,{method:'POST'}).catch(()=>{});
  setTimeout(refresh,1500);
}
refresh();setInterval(refresh,2500);
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const { method, url } = req;
  if (method === "GET" && url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(PAGE);
  }
  if (method === "GET" && url === "/api/status") {
    const running = await portUp(APP_PORT);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ running, building, url: running ? tunnelUrl() : null }));
  }
  if (method === "POST" && url === "/api/start") {
    await startApp();
    res.writeHead(200); return res.end("ok");
  }
  if (method === "POST" && url === "/api/stop") {
    await stopApp();
    res.writeHead(200); return res.end("ok");
  }
  if (method === "POST" && url === "/api/rebuild") {
    await stopApp();
    await rebuild();
    await startApp();
    res.writeHead(200); return res.end("ok");
  }
  res.writeHead(404); res.end("not found");
});

// localhost only — never exposed through the tunnel
server.listen(CTRL_PORT, "127.0.0.1", () => {
  console.log(`RWA Control Panel → http://localhost:${CTRL_PORT}`);
});
