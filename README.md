# RWA Tokenization Workflow

Control dashboard for a multi-agent real-world-asset tokenization pipeline. Clone it
anywhere, run it, and drive the whole operation from one private interface.

## Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS** — dark, Vercel-clean, rich dashboard
- Cookie-based login (HMAC-signed session, credentials in `.env.local`)

## Quick start

```bash
npm install
cp .env.local.example .env.local   # then edit the values
npm run dev                        # http://localhost:3000
```

Sign in with the `DASHBOARD_USER` / `DASHBOARD_PASSWORD` you set in `.env.local`.

## Dashboard tabs

| Tab | What it does |
| --- | --- |
| **Pipeline** | Live view of every agent, statuses, loop counts, global elapsed timer. "Start run" simulates a pass until the orchestration backend is wired in. |
| **Tokenomics** | Live token-economics model with the same red-flag checks the Tokenomics Agent runs. |
| **Property** | Property inputs the Property Analyst and Tokenization Specialist work from, with cap-rate / LTV snapshot. |
| **Alerts** | Proactive flags from the Master Operations Manager, with intervention controls. |

## The agent pipeline

```
Agent 0   Master Operations Manager   (oversight — watches everything, reports to you)
Agent 1   Property Investment Analyst
Agent 1.5 Tokenization Specialist     (approval gate — you confirm strategy)
Agent 2   Legal Compliance      ┐ collaborate
Agent 3   Business Development   ┘ (drafts SPV + offering docs)
Agent 3.5 Tokenomics             (loops until math confirmed)
          ┌──────────┬──────────┐  simultaneous handoff
       SC Team    FE Team    BE Team   (coder ↔ auditor loops, Ponytail Ultra)
          └──────────┴──────────┘
          Test Team               (mock env, routes bugs back)
          SC Auditor — Gate       (one-pass independent security audit)
Agent 8   Deployment Agent        (Sepolia → verify → mainnet)
Agent 9   Final Validation        (pipeline audit + investor sanity + Sepolia mock txn)
```

The full definition lives in [`lib/agents.ts`](lib/agents.ts).

## Ponytail

The three coding teams run under [Ponytail](https://github.com/DietrichGebert/ponytail)
**Ultra** mode (code minimalism). Each team's auditor — and the independent SC Auditor
gate — is briefed that minimal, one-liner patterns are intentional and should be judged
on correctness, not verbosity.

## Roadmap

The orchestration engine (`lib/orchestration/engine.ts`) and per-agent knowledge
system (`lib/knowledge.ts`) are wired in. `runStage()` in the engine is the seam
where live Claude agent executors plug in next.

## Claude integration

Set `ANTHROPIC_API_KEY` in `.env.local` and every agent runs live, plus each
agent's knowledge feed refreshes via Claude web search (cached 6h per domain).
Without a key, the dashboard serves the seeded June 2026 snapshot.

### Per-agent model selection

Each agent uses the most cost-appropriate model for its job (`lib/orchestration/roles.ts`):

| Model | Agents |
| --- | --- |
| **Opus 4.8** | Tokenization Specialist, Legal, Tokenomics, Smart Contract team, SC Audit gate, Final Validation — high-stakes reasoning & security |
| **Sonnet 4.6** | Business Dev, Frontend, Backend, Test, Deployment, knowledge refresh — solid mid-tier work |
| **Haiku 4.5** | Property Analyst — structured first-pass analysis |

Set `CLAUDE_MODEL` to force-pin every agent to one model (cost control / testing);
`KNOWLEDGE_MODEL` overrides just the news refresh.

### RTK — token optimization (optional dev tool)

[RTK](https://github.com/rtk-ai/rtk) compresses CLI command output (60–90% fewer
tokens) before it reaches an AI coding assistant. It's wired into this repo
(`CLAUDE.md`, `.rtk/filters.toml`) and, on the dev machine, as a global Claude
Code hook. It's a **development** aid — it does not affect the deployed app or the
agents' API calls. Install the binary from the RTK releases page; a fresh clone
runs fine without it.

## Security

- `.env.local` is gitignored — never commit credentials.
- Session cookies are HMAC-signed, `httpOnly`, and `secure` in production.
- Rotate `SESSION_SECRET` and the dashboard password before any real deployment.
