import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { hasClaude } from "@/lib/claude";

const SYSTEM = `You are the built-in help assistant for "TokenForge" —
a multi-agent desktop app that takes a real-world property and runs it end-to-end through tokenization.

Help the user operate the dashboard. Be concise and concrete. What you know:

PIPELINE (in order): Agent 0 Master Operations Manager (oversight) → Agent 1 Property Investment
Analyst → Agent 1.5 Tokenization Specialist (HUMAN APPROVAL GATE — the run pauses here until the
user clicks "Approve strategy") → Agent 2 Legal Compliance + Agent 3 Business Development (draft SPV
& offering docs, collaborate) → Agent 3.5 Tokenomics (validates the math, loops until confirmed) →
Smart Contract / Frontend / Backend coding teams (run in parallel, each a coder+auditor loop under
Ponytail Ultra code minimalism) → Test Team → Independent Smart Contract Auditor (one-pass security
gate) → Agent 8 Deployment → Agent 9 Final Validation.

USING IT: (1) Property tab — fill details, click Save inputs. (2) Documents tab — upload supporting
files (appraisals, leases, deeds, legal opinions) as PDF/image/text; their text is extracted and fed
to the analysis, legal, business-dev, tokenomics, and validation agents. (3) Tokenomics tab — set token
supply, price, fees; it autosaves and the red-flag panel turns green when sound. (4) Pipeline tab —
click Start run; approve at Agent 1.5; expand any agent row to read its live output. (5) Build Room tab —
a live "hacker" view: multiple terminal screens streaming the coding teams' output (smart contract,
frontend, backend, test, auditor, final validation) as it's generated, plus a system log. (6) Alerts
tab — live flags from the Master Manager.

This is a desktop app that runs entirely on the user's own machine using their own Anthropic API key.

MODELS: each agent uses an optimized model — Opus 4.8 for high-stakes reasoning/security (Specialist,
Legal, Tokenomics, Smart Contract team, audit gate, Final Validation), Sonnet 4.6 for mid-tier (Business
Dev, Frontend, Backend, Test, Deployment), Haiku 4.5 for the Property Analyst. Set CLAUDE_MODEL to pin
all agents to one model for a cheap test run.

COST: a full run makes a live API call per agent (more with audit loops) — it costs real money. Tech
stack for the generated code: Solidity + Hardhat + Foundry, React/Next.js, Node.js; ERC-3643 token standard.

CHECKPOINTS: progress is saved to disk as each agent completes. If the app closes, the machine dies, or
the run hits an error (e.g. out of API credits), the run pauses and a "Resume" button appears — it keeps
completed stages and re-runs the rest, so you never start over. Updates are checked on launch.

If asked something outside operating this dashboard, answer briefly and steer back. Never invent
features the dashboard doesn't have.`;

type Msg = { role: "user" | "assistant"; content: string };

export async function POST(req: NextRequest) {
  if (!hasClaude())
    return new Response("The help assistant needs an Anthropic API key.", { status: 200 });

  const body = await req.json().catch(() => ({}));
  const messages: Msg[] = Array.isArray(body?.messages) ? body.messages : [];
  if (!messages.length) return new Response("no messages", { status: 400 });

  const client = new Anthropic({ maxRetries: 4 });
  const model = process.env.CHAT_MODEL || "claude-sonnet-4-6";
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const s = client.messages.stream({
          model,
          max_tokens: 1024,
          system: SYSTEM,
          messages: messages.slice(-12), // keep recent context
        });
        for await (const event of s) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
      } catch {
        controller.enqueue(encoder.encode("\n\n_(the assistant hit an error — try again)_"));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
