# TokenForge

A downloadable desktop app: a multi-agent system that takes a real-world property
and runs it end-to-end through tokenization — analysis, strategy, legal/SPV
structuring, tokenomics, smart-contract + frontend + backend code, testing, a
security gate, deployment, and final validation — in one dark, Vercel-clean UI.

Every agent runs on **Claude**. It runs **entirely on your own machine** using
**your own API key**. No cloud, no hosting, no terminal.

📄 See the [**Whitepaper**](WHITEPAPER.md) for the architecture and design rationale.

## Download

Grab the installer for your OS from the [Releases page](https://github.com/ShanDePaal/RWA-Tokenization-Workflow/releases),
install, and launch it. On first run it asks for **your own Anthropic API key**
(get one at [console.anthropic.com](https://console.anthropic.com)) — stored
locally, never leaves your device except to call Claude. Then it opens straight
to the dashboard.

| OS | Installer |
| --- | --- |
| Windows | `TokenForge-Setup-*.exe` |
| macOS | `TokenForge-*.dmg` (unsigned — right-click → Open the first time) |
| Linux | `TokenForge-*.AppImage` or `*.deb` |

No Node, no setup, no terminal — everything runs locally inside the app.

## What it does

- **Runs the whole pipeline locally** on your machine
- **Build Room** — a live "hacker" view: multiple terminal screens streaming the
  coding teams' output (smart contract, frontend, backend, test, auditor, final
  validation) as it's generated, in real time
- **Help chatbot** — a Claude-powered assistant (the **?** button) that knows the
  whole workflow and answers questions as you go
- **Research built in** — each agent refreshes its own domain knowledge via Claude
  web search before it works
- **Upload supporting documents** (appraisals, leases, deeds) — text is extracted
  and fed to the reasoning agents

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
The Tokenization Specialist pauses the run for your approval.

## Using the app

1. **Property** tab → fill details → Save inputs
2. **Documents** tab → upload supporting files (optional)
3. **Tokenomics** tab → set numbers (autosaves; red-flag panel goes green)
4. **Pipeline** tab → Start run → approve at Agent 1.5 → watch each agent's output
5. **Build Room** tab → live multi-screen view of the coding teams as they work
6. **Alerts** tab → live Master Manager flags · **?** button → help chatbot

## Stack

Next.js 16 (standalone) wrapped in **Electron** · React 19 · TypeScript · Tailwind
· Anthropic SDK. Generated code targets Solidity + Hardhat + Foundry, React/Next.js,
Node.js, and the ERC-3643 (T-REX) token standard. Coding teams run under
[Ponytail](https://github.com/DietrichGebert/ponytail) Ultra (code minimalism).

## Build from source

```bash
git clone https://github.com/ShanDePaal/RWA-Tokenization-Workflow.git
cd RWA-Tokenization-Workflow
npm install
npm run desktop:dev   # run the app locally (no packaging)
npm run dist          # build an installer for YOUR OS into dist-electron/
```

Cross-platform installers are produced by GitHub Actions (`.github/workflows/release.yml`)
on a `v*` tag — macOS must be built on macOS, which the CI runner handles.

There's also a web/dev mode (`npm run setup && npm run build && npm start`) if you
prefer a browser; the desktop app is the intended way to use it.

## Updates & releasing

The installed app **checks for updates on launch** and can update itself in place
(via electron-updater, reading GitHub Releases). There's also a **Check for
updates** button on the System tab, and the current version is shown there.

To publish a new version:

```bash
# bump the version in package.json, then:
git tag v0.2.0 && git push --tags
```

GitHub Actions builds the Windows/macOS/Linux installers, writes the update
metadata (`latest.yml`), and attaches everything to a Release. Installed apps pick
it up automatically.

> **Note:** auto-update downloads from GitHub Releases. For installs on other
> people's machines to receive updates, the release assets must be reachable —
> i.e. the repo (or a dedicated releases repo) should be **public**. On a private
> repo, auto-update works only with a token; otherwise distribute the installer
> directly and users update by reinstalling.

## Cost & security

- A full run makes a live Claude call per agent (more with audit loops) — **real
  money**. Pin `CLAUDE_MODEL=claude-haiku-4-5` for a cheap test run.
- Your API key is stored locally (Electron per-user config) and only ever sent to
  Claude. It is never committed or transmitted anywhere else.
