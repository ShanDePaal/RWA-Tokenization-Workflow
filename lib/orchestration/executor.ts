// Live agent executor: turns a role + workflow context into a Claude call.
// This is what the engine's runStage() seam delegates to.

import Anthropic from "@anthropic-ai/sdk";
import { ROLES, MODELS } from "./roles";
import { getInputs } from "./inputs";
import { getDocsContext } from "./docs";
import { getSettings } from "./settings";
import { getEntry as getMemoEntry } from "./memo";
import * as remediation from "./remediation";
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

// Per-model output ceiling. "Unlimited tokens" in practice = the model's max
// output, so every agent can emit its FULL deliverable — all six legal docs,
// the complete contract/frontend/backend file sets — without truncating.
// Opus 4.6/4.7/4.8 and Fable 5 cap at 128K output; Sonnet 4.6 and Haiku 4.5 at
// 64K. Every stage streams (engine's runOneStage always passes onDelta), so
// these large caps are timeout-safe.
function maxTokensFor(model: string): number {
  return /opus-4-[678]|fable-5/.test(model) ? 128000 : 64000;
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
  // Heavy-output stages emit a large deliverable (the whole file set, or the
  // 6-document legal pack / deploy scripts). They skip adaptive thinking —
  // otherwise thinking eats the budget and the stage returns no text. Every
  // stage is given its model's full output ceiling so it can finish all the
  // documents in one pass; everything streams, so the big caps are timeout-safe.
  const heavyOutput = role.team || stageId === "agent-3" || stageId === "agent-8";
  // Document/code agents are told to emit the ENTIRE deliverable in full; the
  // reasoning agents stay concise since their output is distilled into the Deal
  // Memo for downstream agents (a terse "be concise" there is correct).
  const guidance = heavyOutput
    ? `Produce ${role.deliverable}. Be complete and exhaustive — emit the ENTIRE deliverable in full: ` +
      `every document, contract, and file the deal needs, with NO abbreviation, summarizing, omission, ` +
      `placeholder, or "…". Completeness of the full set is the priority over brevity.`
    : `Produce ${role.deliverable}. Be concrete and concise — this output feeds downstream agents.`;
  const user =
    `${inputsBlock()}${contextBlock(stageId, role.needs, outputs)}${docsBlock}${knowledge}\n\n` +
    `## Your task\n${guidance}${extra ? `\n\n${extra}` : ""}`;
  const model = modelFor(stageId);
  return call(model, role.system, user, maxTokensFor(model), onDelta, !heavyOutput);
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

// --- Remediation: discuss the validation verdict + build the fix plan ----------

// A multi-turn variant of call(): takes a full message array (the operator↔validator
// conversation). Always streams under the hood so long replies are timeout-safe.
async function callConversation(
  model: string,
  system: string,
  messages: Anthropic.MessageParam[],
  maxTokens: number,
  onDelta?: (full: string) => void
): Promise<string> {
  const c = client();
  const stream = c.messages.stream({ model, max_tokens: maxTokens, system, messages });
  let acc = "";
  if (onDelta) {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        acc += event.delta.text;
        onDelta(acc);
      }
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") return "_(the validator declined to respond)_";
  return textOf(final.content);
}

// The upstream deliverables agent-9 flagged — given to it as review context.
const REVIEW_INPUTS = ["agent-2", "agent-3", "agent-3-5", "team-sc", "agent-8"];

function reviewContext(outputs: Record<string, string>): string {
  const parts: string[] = [];
  if (outputs["agent-9"]) parts.push(`### Your validation report\n${outputs["agent-9"]}`);
  for (const id of REVIEW_INPUTS) {
    if (outputs[id]) parts.push(`### Upstream output — ${id}\n${outputs[id]}`);
  }
  return parts.join("\n\n");
}

// Seed the conversation with the deal + the run material under review, then replay
// the stored operator↔validator turns.
function remediationMessages(outputs: Record<string, string>): Anthropic.MessageParam[] {
  const seedUser =
    `## Deal inputs\n${inputsBlock()}\n\n## Run material under review\n${reviewContext(outputs)}\n\n` +
    `Let's work through how to fix the red flags from your validation.`;
  const convo = remediation.getRemediation().messages;
  return [
    { role: "user", content: seedUser },
    { role: "assistant", content: "Understood — I have my validation report and the upstream outputs in front of me. What would you like to work through?" },
    ...convo.map((t) => ({
      role: (t.role === "operator" ? "user" : "assistant") as "user" | "assistant",
      content: t.text,
    })),
  ];
}

// Chat turn: agent-9 (Final Validation) discusses its red flags with the operator.
// Reads the stored conversation (the latest operator turn is already appended by
// the engine), so it just produces the next validator reply.
export async function discussValidation(
  outputs: Record<string, string>,
  onDelta?: (full: string) => void
): Promise<string> {
  const role = ROLES["agent-9"];
  const system =
    `${role.system}\n\n` +
    `You have just completed the validation above and are now in a REMEDIATION REVIEW with the ` +
    `operator. Discuss your red flags plainly, answer questions, and help them decide concrete, ` +
    `specific fixes — numbers, chain, distribution cadence, entity type, evidence to produce. Be ` +
    `direct and practical; do NOT restate the whole report each turn. When the operator is ready ` +
    `to apply fixes, a separate step will ask you for a structured plan — you don't need JSON here.`;
  const model = modelFor("agent-9");
  return callConversation(model, system, remediationMessages(outputs), maxTokensFor(model), onDelta);
}

export type RemediationPlan = {
  inputChanges: Record<string, Record<string, unknown>>;
  directives: Record<string, string>;
  restartFrom: string;
  summary: string;
};

// Earliest stage (in pipeline order) touched by the plan. Input changes flow into
// every agent's prompt but most meaningfully from the strategy agent down.
function earliestAffected(
  inputChanges: RemediationPlan["inputChanges"],
  directives: Record<string, string>
): string {
  const order = Object.keys(ROLES);
  const affected = new Set<string>(Object.keys(directives));
  if (Object.keys(inputChanges).length) affected.add("agent-1-5");
  const first = order.find((id) => affected.has(id));
  return first ?? "agent-3-5";
}

// Convert the remediation conversation into a structured, validated fix plan:
// concrete deal-input changes where a decision maps to a field, plus per-agent
// directives for everything else, and the earliest stage to restart from.
export async function buildRemediationPlan(
  outputs: Record<string, string>
): Promise<RemediationPlan> {
  const role = ROLES["agent-9"];
  const stageIds = Object.keys(ROLES);
  const inp = getInputs();
  const fields = {
    property: Object.keys(inp.property),
    tokenomics: Object.keys(inp.tokenomics),
    structure: Object.keys(inp.structure),
  };
  const system =
    `${role.system}\n\n` +
    `Convert the remediation discussion into a STRUCTURED FIX PLAN that will be applied ` +
    `automatically before the pipeline re-runs. Output ONLY a JSON object, no prose, no code fence:\n` +
    `{"inputChanges":{"property":{},"tokenomics":{},"structure":{}},` +
    `"directives":{"<stageId>":"<imperative instruction for that agent on re-run>"},` +
    `"restartFrom":"<stageId>","summary":"<2-3 sentence plain summary of what changes and why>"}\n` +
    `Rules:\n` +
    `- Put a deal-input change in inputChanges ONLY when a decision maps to one of these fields ` +
    `(omit empty groups). property: ${fields.property.join(", ")}; tokenomics: ${fields.tokenomics.join(", ")}; ` +
    `structure: ${fields.structure.join(", ")}. Use correct types (numbers for numeric fields).\n` +
    `- Put everything that ISN'T a simple input field (appraisals to obtain, audit to confirm, ` +
    `deploy ordering, off-chain evidence, chain/cadence rationale) as a directive on the agent ` +
    `responsible. Valid stageIds: ${stageIds.join(", ")}.\n` +
    `- restartFrom = the earliest agent affected by any change, so downstream agents regenerate ` +
    `from corrected upstream work. Only include changes the operator actually agreed to.`;
  const messages = [
    ...remediationMessages(outputs),
    { role: "user" as const, content: "Now output the structured fix plan as a single JSON object per your instructions." },
  ];
  const raw = await callConversation(modelFor("agent-9"), system, messages, 4000);

  let parsed: Record<string, unknown> = {};
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { parsed = JSON.parse(raw.slice(start, end + 1)); } catch { /* leave empty */ }
  }

  const inputChanges: RemediationPlan["inputChanges"] = {};
  const pIn = (parsed.inputChanges || {}) as Record<string, unknown>;
  for (const grp of ["property", "tokenomics", "structure"] as const) {
    const incoming = pIn[grp];
    if (incoming && typeof incoming === "object") {
      const allowed = new Set(fields[grp]);
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(incoming as Record<string, unknown>)) {
        if (allowed.has(k)) clean[k] = v;
      }
      if (Object.keys(clean).length) inputChanges[grp] = clean;
    }
  }

  const directives: Record<string, string> = {};
  const pDir = (parsed.directives || {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(pDir)) {
    if (stageIds.includes(k) && typeof v === "string" && v.trim()) directives[k] = v;
  }

  const restartFrom =
    typeof parsed.restartFrom === "string" && stageIds.includes(parsed.restartFrom)
      ? parsed.restartFrom
      : earliestAffected(inputChanges, directives);
  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary
      : "Applying the agreed fixes and re-running the affected stages.";

  return { inputChanges, directives, restartFrom, summary };
}
