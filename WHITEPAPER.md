# TokenForge — Technical Whitepaper

**A local-first, multi-agent system for real-world-asset tokenization.**

Version 0.1 · 2026

---

## Abstract

Tokenizing a real-world asset (RWA) — turning a building, a lease, or a fund into
on-chain tokens — is not a single task. It is a pipeline of interdependent
disciplines: investment analysis, strategy, securities law, SPV structuring,
token economics, smart-contract and application engineering, security auditing,
deployment, and validation. Each step requires specialist judgment, and a mistake
in one propagates into the next.

**TokenForge** models that pipeline as a coordinated team of AI agents, each a
specialist in one step, each kept current on its own domain, and each handing a
structured result to the next. It runs as a downloadable desktop application on
the user's own machine, powered by the user's own Anthropic API key, with no
servers, no hosting, and no data leaving the device except the calls to Claude.

This paper describes the architecture, the agent design, the model strategy, and
the privacy and security model.

---

## 1. The problem

RWA tokenization sits at the intersection of finance, law, and software. A typical
project must answer, in order:

1. *Should this asset be tokenized at all, and how — fractional, full, or not?*
2. *What legal structure and securities exemption applies in this jurisdiction?*
3. *What entity (SPV) holds the asset, and what do the offering documents say?*
4. *Do the token economics actually work — supply, price, yield, dilution, fees?*
5. *What does the on-chain and off-chain software look like, and is it secure?*
6. *How is it deployed, and does the end-to-end system behave as specified?*

Today this is done by assembling a team of expensive specialists over months. The
knowledge is fragmented, the hand-offs are lossy, and the feedback loops are slow.
The cost and coordination overhead put structured tokenization out of reach for
most asset owners.

## 2. Approach: a coordinated agent pipeline

TokenForge treats the workflow as an **org chart of specialist agents** rather than
a single monolithic prompt. Each agent has a defined role, a defined set of inputs
(the deal parameters, uploaded documents, and the outputs of upstream agents), and
a defined deliverable. A master orchestrator sequences them, runs independent
stages in parallel, enforces a human approval gate, and surfaces a live activity
feed.

This mirrors how the work is actually done by people — and makes each step
inspectable, re-runnable, and grounded in the specific deal rather than generic
advice.

## 3. Architecture

### 3.1 The pipeline

```
Agent 0   Master Operations Manager   — oversight, sequencing, alerts
Agent 1   Property Investment Analyst — fractional / full / do-not-tokenize
Agent 1.5 Tokenization Specialist     — strategy across 5 dimensions  [HUMAN GATE]
Agent 2   Legal Compliance            ┐ collaborate on jurisdiction,
Agent 3   Business Development        ┘ securities exemption, SPV + offering docs
Agent 3.5 Tokenomics                  — verifies the math; loops until confirmed
          ┌──────────┬──────────┐  run in parallel
       SC Team    FE Team    BE Team   — coder ↔ auditor loops
          └──────────┴──────────┘
          Test Team                   — localized integration testing
          Independent SC Auditor      — one-pass security gate (OWASP SC Top 10)
Agent 8   Deployment                  — testnet → mainnet plan + scripts
Agent 9   Final Validation            — end-to-end consistency + mock Sepolia txn
```

### 3.2 The orchestration engine

A dependency-graph scheduler drives the pipeline:

- **Sequencing** — each stage starts only when its upstream dependencies complete.
- **Parallelism** — the three engineering teams (smart contract, frontend,
  backend) run concurrently; the Test Team waits for all three.
- **Human approval gate** — after the Tokenization Specialist produces strategy
  options, the pipeline pauses until the operator approves. Nothing structural
  proceeds without a human decision.
- **Auditor loops** — each engineering team runs a coder→auditor cycle. The
  auditor returns a structured verdict; if it flags a blocking issue, the coder
  revises and the cycle repeats, capped to bound cost and escalated to the
  operator if exceeded.
- **Streaming** — every agent streams its output token-by-token into shared run
  state, enabling the live "Build Room" view.

### 3.3 The agents are grounded, not generic

Each agent's prompt is assembled from three sources:

1. **Deal inputs** — the property details and tokenomics the operator enters.
2. **Upstream context** — the structured outputs of the agents before it.
3. **Live domain intelligence** — before working, each agent refreshes its own
   domain knowledge via Claude's web search (cached per domain), so its reasoning
   reflects current regulation, standards, and market data rather than a training
   snapshot.

Operators may also upload **supporting documents** (appraisals, leases, deeds,
legal opinions). Their text is extracted — including from scanned PDFs and images
via Claude's vision — and fed to the reasoning agents.

## 4. Model strategy

Not every step needs the same horsepower. TokenForge assigns each agent the most
cost-appropriate Claude model:

| Tier | Agents | Rationale |
| --- | --- | --- |
| **Opus 4.8** | Tokenization Specialist, Legal, Tokenomics, Smart-Contract team, Security gate, Final Validation | High-stakes reasoning and security — correctness over cost |
| **Sonnet 4.6** | Business Dev, Frontend, Backend, Test, Deployment, research, doc extraction | Strong mid-tier work at a fraction of the cost |
| **Haiku 4.5** | Property Analyst | Light, structured first-pass analysis |

A **performance mode** downshifts the heaviest model and runs the engineering
teams sequentially, lowering both cost and the local rendering load on modest
hardware. The app's first-run **system check** inspects CPU and RAM and
recommends this mode where appropriate.

## 5. Local-first architecture

TokenForge is a desktop application built on Electron wrapping a Next.js server
that runs locally, bound to `127.0.0.1`.

- **Bring your own key.** On first run the app asks for the user's own Anthropic
  API key, stored only in the OS user-config directory on the device.
- **No servers, no accounts, no telemetry.** The only outbound traffic is the
  calls to the Anthropic API that the agents make. Deal data, documents, and
  generated artifacts stay on the machine.
- **Self-contained.** The bundled server runs on Electron's own Node runtime, so
  end users install nothing else.
- **No login.** Because it is a single-user local app, there is no authentication
  layer — one less thing to misconfigure or leak.

This makes the privacy model simple to reason about: sensitive financial and
legal material never touches a third-party server operated by TokenForge, because
there is no such server.

## 6. The Build Room

Because the engineering agents stream their output, TokenForge presents a live
**Build Room** — a grid of terminal-style screens, one per engineering stage,
showing the smart-contract, frontend, backend, test, audit, and validation work
being written in real time, alongside a system log of orchestrator events. It
turns an opaque multi-minute run into something the operator can watch and follow.

## 7. Security & limitations

TokenForge is a drafting and reasoning tool, not a substitute for licensed
professionals.

- **Generated code must be independently audited** before any value is at risk.
  The built-in security gate checks against the OWASP Smart Contract Top 10, but
  on-chain code handling real assets requires a professional human audit.
- **Output is not legal, financial, or tax advice.** The legal and tokenomics
  agents produce drafts and analysis to inform professional review, not to
  replace it. Securities law is jurisdiction-specific and changes; a qualified
  attorney must sign off on any real offering.
- **The operator is in the loop by design.** The approval gate exists precisely
  because a human must own the strategic and legal decisions.

## 8. Technology

Next.js 16 (standalone server) · React 19 · TypeScript · Electron · the Anthropic
SDK with streaming, adaptive thinking, server-side web search, and vision.
Generated code targets Solidity with Hardhat and Foundry, React/Next.js, Node.js,
and the ERC-3643 (T-REX) permissioned-token standard. Engineering agents operate
under a code-minimalism discipline (Ponytail).

## 9. Distribution & versioning

TokenForge ships as a signed-by-the-user-trusted installer for Windows, macOS,
and Linux, built reproducibly by CI. The application checks for new versions on
launch and can update itself in place, so improvements to agents, models, and the
pipeline reach users without a reinstall.

## 10. Conclusion

The expertise required to tokenize a real-world asset is not scarce because it is
unknowable — it is scarce because it is fragmented across disciplines and
expensive to assemble. By encoding that pipeline as a team of grounded,
specialist agents that run privately on the user's own machine, TokenForge lowers
the barrier to structured, defensible tokenization while keeping a human firmly in
control of the decisions that matter.

---

*TokenForge is open for self-hosting and inspection. It produces drafts and
analysis for professional review; it does not provide legal, financial, or
investment advice.*
