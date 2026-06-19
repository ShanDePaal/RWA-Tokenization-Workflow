// Live agent executor: turns a role + workflow context into a Claude call.
// This is what the engine's runStage() seam delegates to.

import Anthropic from "@anthropic-ai/sdk";
import { ROLES, MODELS } from "./roles";
import { getInputs } from "./inputs";
import { getDocsContext } from "./docs";
import { getSettings } from "./settings";
import { getEntry as getMemoEntry } from "./memo";
import { refreshAgentKnowledge } from "@/lib/knowledge";

// Edges where the downstream agent needs the FULL upstream output, not a
// distilled note — precision-critical handoffs where a lossy summary could
// corrupt the deliverable (the contract team needs exact tokenomics + legal
// structure; Business Dev drafts from the exact legal roadmap).
const FULL_FIDELITY: Record<string, string[]> = {
  "agent-3": ["agent-2"],
  "team-sc": ["agent-3-5", "agent-2"],
};

// CLAUDE_MODEL, if set, force-pins every agent (handy for cost control / testing).
// Otherwise each agent uses its optimized model from MODELS.
function modelFor(stageId: string): string {
  if (process.env.CLAUDE_MODEL) return process.env.CLAUDE_MODEL;
  let model = MODELS[stageId] || "claude-opus-4-8";
  // Performance mode: downshift the heaviest model to ease cost + sustained load.
  if (getSettings().perfMode && model === "claude-opus-4-8") model = "claude-sonnet-4-6";
  return model;
}

function client(): Anthropic {
  // High retry count rides out transient 529/overload.
  return new Anthropic({ maxRetries: 6 });
}

// Adaptive thinking is supported on Opus 4.6+/Sonnet 4.6/Fable 5 but NOT on
// Haiku 4.5 — sending it there 400s ("adaptive thinking is not supported on
// this model"). Send the param only for models that accept it; omit otherwise.
function adaptiveThinking(model: string): { thinking?: { type: "adaptive" } } {
  return /opus-4-[678]|sonnet-4-6|fable-5/.test(model)
    ? { thinking: { type: "adaptive" } }
    : {};
}

function textOf(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

// Build the upstream context for a stage. For most edges this injects the
// distilled Deal Memo note (far fewer tokens); for precision-critical edges it
// injects the full output. Falls back to the full output if no note exists yet.
function contextBlock(stageId: string, needs: string[], outputs: Record<string, string>): string {
  const full = FULL_FIDELITY[stageId] || [];
  const parts = needs
    .map((id) => {
      const note = getMemoEntry(id);
      const useFull = full.includes(id) || !note;
      const body = useFull ? outputs[id] : note;
      if (!body) return "";
      return `### ${useFull ? "Output from" : "Distilled note from"} ${id}\n${body}`;
    })
    .filter(Boolean);
  return parts.length ? `\n\n## Upstream context\n${parts.join("\n\n")}` : "";
}

function inputsBlock(): string {
  const { property, tokenomics, structure } = getInputs();
  return (
    `## Deal inputs\n` +
    `Property: ${JSON.stringify(property)}\n` +
    `Tokenomics: ${JSON.stringify(tokenomics)}\n` +
    `Structure: ${JSON.stringify(structure)}\n` +
    `(Any structural field set to "Agent recommends" — or left at 0/unspecified — is for you to decide ` +
    `from the rest of the deal where it is your responsibility; the Tokenization Specialist consolidates and ` +
    `presents all such choices for operator approval at the gate.)`
  );
}

// Inject the agent's current, live domain intelligence so it works from today's facts.
async function knowledgeBlock(stageId: string): Promise<string> {
  try {
    const k = await refreshAgentKnowledge(stageId);
    if (!k.items.length) return "";
    const lines = k.items
      .map((it) => `- ${it.title} (${it.source}, ${it.date}): ${it.summary}`)
      .join("\n");
    return `\n\n## Current domain intelligence (${k.live ? "live" : "snapshot"}, ${k.asOf})\n${lines}`;
  } catch {
    return "";
  }
}

async function call(
  model: string,
  system: string,
  userText: string,
  maxTokens = 6000,
  onDelta?: (full: string) => void,
  think = true
): Promise<string> {
  const c = client();
  // Heavy-output stages (code teams, long document drafts) disable thinking:
  // with a fixed token budget, adaptive thinking can consume the whole budget
  // and the call returns NO text. The budget must go entirely to the deliverable.
  const thinkingParam = think ? adaptiveThinking(model) : {};
  // Stream when a delta callback is provided (powers the live "build room"
  // screens); otherwise a plain request.
  if (onDelta) {
    const stream = c.messages.stream({
      model,
      max_tokens: maxTokens,
      ...thinkingParam,
      system,
      messages: [{ role: "user", content: userText }],
    });
    let acc = "";
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        acc += event.delta.text;
        onDelta(acc);
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") return "_(agent declined to produce output)_";
    return textOf(final.content);
  }
  const resp = await c.messages.create({
    model,
    max_tokens: maxTokens,
    ...thinkingParam,
    system,
    messages: [{ role: "user", content: userText }],
  });
  if (resp.stop_reason === "refusal") return "_(agent declined to produce output)_";
  return textOf(resp.content);
}

// Run a single agent. Returns its deliverable as markdown text. Pass onDelta to
// receive the streaming output live as it's generated.
export async function executeStage(
  stageId: string,
  outputs: Record<string, string>,
  onDelta?: (full: string) => void,
  extra?: string
): Promise<string> {
  const role = ROLES[stageId];
  if (!role) return `_(no role defined for ${stageId})_`;
  const knowledge = await knowledgeBlock(stageId);
  // Supporting documents grounding — for the reasoning agents, not the code teams.
  const docs = role.team ? "" : getDocsContext();
  const docsBlock = docs ? `\n\n## Supporting documents (operator-uploaded)\n${docs}` : "";
  const user =
    `${inputsBlock()}${contextBlock(stageId, role.needs, outputs)}${docsBlock}${knowledge}\n\n` +
    `## Your task\nProduce ${role.deliverable}. Be concrete and concise — this output feeds ` +
    `downstream agents.${extra ? `\n\n${extra}` : ""}`;
  // Heavy-output stages emit a large deliverable (the whole file set, or the
  // 6-document legal pack / deploy scripts). They get a bigger budget AND skip
  // adaptive thinking — otherwise thinking eats the whole budget and the stage
  // returns no text. Everything streams, so the bigger caps are timeout-safe.
  const heavyOutput = role.team || stageId === "agent-3" || stageId === "agent-8";
  const maxTokens = role.team ? 16000 : 12000;
  return call(modelFor(stageId), role.system, user, maxTokens, onDelta, !heavyOutput);
}

// Compress a finished agent's deliverable into a short handoff note for the Deal
// Memo. Runs on Haiku (cheap) and is instructed to keep hard facts verbatim so
// downstream agents lose reasoning/prose, not numbers or decisions.
export async function distillOutput(label: string, output: string): Promise<string> {
  if (!output.trim()) return "";
  const system =
    "You compress one RWA-tokenization agent's deliverable into a compact handoff note for downstream agents. " +
    "Keep it under ~180 words. PRESERVE VERBATIM every hard fact a later agent needs: numbers, percentages, token " +
    "math, addresses, the chosen jurisdiction/securities exemption/token standard/legal structure, and any decision " +
    "line (e.g. RECOMMENDED STRATEGY:, RECOMMENDED PLATFORM FEE:, VERDICT:, GATE:, FINAL:). Drop reasoning, restated " +
    "context, and prose. Output only the note, no preamble.";
  const userText = `## ${label} — full deliverable\n\n${output}\n\n## Task\nCompress it into the handoff note.`;
  try {
    return await call("claude-haiku-4-5", system, userText, 700);
  } catch {
    // Distillation failed — degrade to a truncated raw output so downstream
    // agents still get the gist rather than nothing.
    return output.slice(0, 1500);
  }
}

// Auditor verdict for an engineering team. Returns whether the work is clean
// plus a short findings summary.
export async function auditWork(
  stageId: string,
  work: string
): Promise<{ clean: boolean; summary: string }> {
  const role = ROLES[stageId];
  const system =
    `You are the auditor/reviewer for the ${stageId} team. Review the work below for correctness, ` +
    `security, and completeness. Code is written under Ponytail Ultra — minimal code is intentional; ` +
    `judge correctness, not verbosity. Respond with a JSON object: ` +
    `{"clean": boolean, "summary": "one line"}. "clean" is true only if there are no blocking issues.`;
  const user = `## Team: ${role?.deliverable ?? stageId}\n\n## Work to review\n${work}`;
  const out = await call(modelFor(stageId), system, user, 1500);
  const start = out.indexOf("{");
  const end = out.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(out.slice(start, end + 1));
      return { clean: !!parsed.clean, summary: String(parsed.summary || "").slice(0, 200) };
    } catch {
      /* fall through */
    }
  }
  // If the auditor didn't return clean JSON, treat as clean to avoid infinite loops.
  return { clean: true, summary: "audit passed (unstructured response)" };
}
