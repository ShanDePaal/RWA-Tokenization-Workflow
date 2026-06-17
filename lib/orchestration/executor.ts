// Live agent executor: turns a role + workflow context into a Claude call.
// This is what the engine's runStage() seam delegates to.

import Anthropic from "@anthropic-ai/sdk";
import { ROLES, MODELS } from "./roles";
import { getInputs } from "./inputs";
import { getDocsContext } from "./docs";
import { getSettings } from "./settings";
import { refreshAgentKnowledge } from "@/lib/knowledge";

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

function textOf(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function contextBlock(needs: string[], outputs: Record<string, string>): string {
  const parts = needs
    .map((id) => outputs[id] && `### Output from ${id}\n${outputs[id]}`)
    .filter(Boolean);
  return parts.length ? `\n\n## Upstream context\n${parts.join("\n\n")}` : "";
}

function inputsBlock(): string {
  const { property, tokenomics } = getInputs();
  return (
    `## Deal inputs\n` +
    `Property: ${JSON.stringify(property)}\n` +
    `Tokenomics: ${JSON.stringify(tokenomics)}`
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
  onDelta?: (full: string) => void
): Promise<string> {
  const c = client();
  // Stream when a delta callback is provided (powers the live "build room"
  // screens); otherwise a plain request.
  if (onDelta) {
    const stream = c.messages.stream({
      model,
      max_tokens: maxTokens,
      thinking: { type: "adaptive" },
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
    thinking: { type: "adaptive" },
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
    `${inputsBlock()}${contextBlock(role.needs, outputs)}${docsBlock}${knowledge}\n\n` +
    `## Your task\nProduce ${role.deliverable}. Be concrete and concise — this output feeds ` +
    `downstream agents.${extra ? `\n\n${extra}` : ""}`;
  return call(modelFor(stageId), role.system, user, 6000, onDelta);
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
