# RWA Tokenization Workflow

A multi-agent system that takes a real-world property and runs it end-to-end
through tokenization — analysis, strategy, legal/SPV structuring, tokenomics,
smart-contract + frontend + backend code, testing, a security gate, deployment,
and final validation — all driven from one dark, Vercel-clean web dashboard.

Every agent runs on **Claude**. You host it on **your own machine**, plug in
**your own API key**, and flip it **on/off** — no terminal, no cloud bill.

## Download the desktop app (easiest)

Grab the installer for your OS from the [Releases page](https://github.com/ShanDePaal/RWA-Tokenization-Workflow/releases),
install, and launch it. On first run it asks for **your own Anthropic API key**
(get one at [console.anthropic.com](https://console.anthropic.com)) — stored
locally, never leaves your device except to call Claude. Then it opens straight
to the dashboard.

| OS | Installer |
| --- | --- |
| Windows | `RWA-Workflow-Setup-*.exe` |
| macOS | `RWA-Workflow-*.dmg` (unsigned — right-click → Open the first time) |
| Linux | `RWA-Workflow-*.AppImage` or `*.deb` |

No Node, no setup, no terminal. Maintainers: push a `v*` git tag and GitHub
Actions builds all three and attaches them to a Release automatically.

## Run from source / self-host the web app

The web version adds a Control Panel + shareable URL (handy for phone access).

## Quick start (web)

```bash
git clone https://github.com/ShanDePaal/RWA-Tokenization-Workflow.git
cd RWA-Tokenization-Workflow
npm install
npm run setup          # creates .env.local with a random session secret
# → open .env.local, set ANTHROPIC_API_KEY + DASHBOARD_USER/PASSWORD
npm run build
npm run control        # opens http://localhost:4000 — click Start
```

Then open the live URL the Control Panel shows, log in, and run the workflow.
Requires **Node 20+** and a key from <https://console.anthropic.com>.

## The Control Panel (your on/off switch)

`npm run control` (or the **RWA Control Panel** desktop shortcut on Windows)
opens `http://localhost:4000`:

- **Start** — launches the production server + public tunnel, shows the live URL
- **Stop** — takes the site offline
- **Rebuild & start** — after you change code

It runs as its own local process so it can turn the app back **on** after a Stop.

**Windows** — make it one double-click + auto-start on login:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-shortcuts.ps1
```
**macOS / Linux** — `bash control/launch-control.sh` (or just `npm run control`).

## A permanent public URL

By default the tunnel is **Cloudflare quick** — zero setup, but the URL changes
each Start. For a stable name, set `TUNNEL_PROVIDER` in `.env.local`:

| Provider | Permanent? | Needs |
| --- | --- | --- |
| `cloudflare-quick` (default) | no | nothing |
| `ngrok` | yes | free ngrok account → free static domain + authtoken |
| `cloudflare-named` | yes | Cloudflare account + a domain you own |
| `none` | — | local only |

See `.env.local.example` for the exact variables. Install the matching binary
(`cloudflared` or `ngrok`) and it's picked up from PATH automatically.

## The agent pipeline

```
Agent 0   Master Operations Manager   (oversight)
Agent 1   Property Investment Analyst                         [Haiku 4.5]
Agent 1.5 Tokenization Specialist     (your approval gate)    [Opus 4.8]
Agent 2   Legal Compliance   ┐ collaborate                    [Opus 4.8]
Agent 3   Business Development┘ (SPV + offering docs)          [Sonnet 4.6]
Agent 3.5 Tokenomics          (loops until math confirmed)    [Opus 4.8]
          ┌──────────┬──────────┐  parallel
       SC Team    FE Team    BE Team   (coder↔auditor loops)  [Opus / Sonnet]
          └──────────┴──────────┘
          Test Team                                           [Sonnet 4.6]
          Independent SC Auditor   (one-pass security gate)   [Opus 4.8]
Agent 8   Deployment            (Sepolia → mainnet)           [Sonnet 4.6]
Agent 9   Final Validation      (+ mock Sepolia txn)          [Opus 4.8]
```

Each agent uses the most cost-appropriate model (`lib/orchestration/roles.ts`).
The Tokenization Specialist pauses the run for your approval. Set `CLAUDE_MODEL`
to pin every agent to one model (e.g. Haiku) for a cheap dry run.

## Using the dashboard

1. **Property** tab → fill details → Save inputs
2. **Tokenomics** tab → set numbers (autosaves; red-flag panel goes green)
3. **Pipeline** tab → Start run → approve at Agent 1.5 → expand agents for output
4. **Alerts** tab → live Master Manager flags
5. **? button** (bottom-right) → Claude-powered help chatbot

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind · Anthropic SDK · cookie/HMAC auth.
Generated code targets Solidity + Hardhat + Foundry, React/Next.js, Node.js,
and the ERC-3643 (T-REX) token standard. Coding teams run under
[Ponytail](https://github.com/DietrichGebert/ponytail) Ultra (code minimalism).

## Building the desktop app yourself

```bash
npm install
npm run dist        # builds the installer for YOUR current OS into dist-electron/
```

`npm run desktop:dev` runs the Electron app against a fresh build without
packaging. Cross-platform installers are produced by the GitHub Actions workflow
(`.github/workflows/release.yml`) on a `v*` tag — macOS specifically must be
built on macOS, which the CI runner handles.

## Cost & security

- A full run makes a live Claude call per agent (more with audit loops) — **real
  money**. Pin `CLAUDE_MODEL=claude-haiku-4-5` to test cheaply.
- The public URL is gated only by your dashboard login — use a strong
  `DASHBOARD_PASSWORD` and keep the URL private.
- `.env.local` holds your secrets and is gitignored. Never commit it.
