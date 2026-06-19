// Final handover report — a synthesized, narrative PDF (not a raw transcript).
// Claude distills the whole run into an executive summary, a stage-by-stage
// "what was done", the meaningful decisions with their rationale, risks/commentary,
// and the deliverables. Falls back to the structured dump if there's no API key
// or the synthesis fails, so an export always succeeds.

import Anthropic from "@anthropic-ai/sdk";
import { getInputs } from "./inputs";
import { getStageOutputs, exportReport } from "./engine";
import * as memo from "./memo";
import { textToPdf } from "./pkg/pdf";
import { hasClaude } from "@/lib/claude";

const SYSTEM =
  "You are writing the FINAL HANDOVER REPORT for a completed real-world-asset tokenization run. Your reader is the " +
  "operator and their stakeholders (sponsor, counsel, investors). Synthesize the source material below into a clear, " +
  "professional report in Markdown — narrative prose, NOT a transcript or a copy-paste of the agents' output. Use " +
  "exactly these sections:\n" +
  "# <Property name> — Tokenization Report\n" +
  "## Executive summary — 1–2 paragraphs: what was built end to end and the headline structure (asset, instrument, " +
  "token standard, chain, exemption, raise).\n" +
  "## What was done — walk the pipeline stage by stage; each stage a short titled paragraph stating the concrete " +
  "OUTCOME it produced (not how it works).\n" +
  "## Key decisions — every meaningful decision as a bold one-line decision followed by 2–4 sentences of RATIONALE " +
  "and any trade-off or alternative rejected. Cover at least: token standard, securities exemption, blockchain, " +
  "platform/management fees, distribution model, on- vs off-chain owner retention, compliance design (lock-up, holder " +
  "cap, whitelist), the smart-contract set, and the audit outcome.\n" +
  "## Risks & commentary — the caveats that matter: legal/market/technical risks, anything an investor or operator " +
  "must know, and overall readiness.\n" +
  "## Recommendations to perfect the tokenization — concrete, prioritized actions to take this deal from its current " +
  "state to investor-ready and validator-approved. DERIVE them primarily from the Final Validation agent's verdict and " +
  "red flags, plus the tokenomics and legal findings. Each item: a **bold action** then 1-2 sentences of exactly what " +
  "to change and why it matters. Order by impact — blocking issues first. If the validation verdict is APPROVED, give " +
  "polish/enhancement recommendations that make an already-sound deal stronger instead.\n" +
  "## Deliverables — what the handover package contains (contracts, legal docs, frontend, backend, deployment plan).\n" +
  "Be specific: quote concrete figures (valuation, token supply/price, fees, yield, lock-up, holder cap) from the " +
  "source. Do NOT invent anything not present in the source. Keep it tight and readable — favour clarity over length.";

async function narrativeMarkdown(): Promise<string> {
  const inputs = getInputs();
  const stages = getStageOutputs().filter((s) => s.output?.trim());
  if (!hasClaude() || !stages.length) return exportReport().markdown;

  const dealBlock =
    `Property: ${JSON.stringify(inputs.property)}\n` +
    `Tokenomics: ${JSON.stringify(inputs.tokenomics)}\n` +
    `Structure: ${JSON.stringify(inputs.structure)}`;
  const memoMd = memo.hasEntries() ? memo.renderMarkdown() : "";
  // The report needs each stage's reasoning and decisions, not its raw code —
  // strip fenced code blocks and cap length so synthesis stays fast.
  const stripCode = (t: string) => t.replace(/```[\s\S]*?```/g, "\n[code omitted — see contracts/ and src in the package]\n");
  const trim = (t: string) => stripCode(t).slice(0, 6000);
  // The Final Validation agent's findings drive the Recommendations section — keep
  // its output in full (its required-fixes list sits at the very end and must not
  // be truncated by the length cap).
  const source = stages
    .map((s) => `### ${s.label}\n${s.id === "agent-9" ? stripCode(s.output) : trim(s.output)}`)
    .join("\n\n");
  const user =
    `## Deal inputs\n${dealBlock}\n\n` +
    (memoMd ? `## Distilled deal memo\n${memoMd}\n\n` : "") +
    `## Agent outputs (source material to synthesize — do not copy verbatim)\n${source}\n\n` +
    `## Task\nWrite the final handover report per your instructions.`;

  try {
    const c = new Anthropic({ maxRetries: 3 });
    // Sonnet 4.6 — strong synthesis. No thinking param sent so a CLAUDE_MODEL=haiku
    // pin can't 400 it; the fallback covers any other failure. Streamed so a long
    // synthesis can't trip the non-streaming timeout guard.
    const stream = c.messages.stream({
      model: process.env.REPORT_MODEL || "claude-sonnet-4-6",
      max_tokens: 12000,
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
    const final = await stream.finalMessage();
    const text = final.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return text || exportReport().markdown;
  } catch {
    return exportReport().markdown;
  }
}

// The narrative report rendered to PDF, ready for the native save dialog.
export async function buildReportPdf(): Promise<{ filename: string; base64: string }> {
  const md = await narrativeMarkdown();
  const name = getInputs().property.name || "RWA";
  // textToPdf draws its own title heading; drop a leading "# ..." so it isn't doubled.
  const body = md.replace(/^\s*#\s+.*\n+/, "");
  const pdf = await textToPdf(`${name} — Tokenization Report`, body);
  return {
    filename: `tokenforge-report-${new Date().toISOString().slice(0, 10)}.pdf`,
    base64: Buffer.from(pdf).toString("base64"),
  };
}
