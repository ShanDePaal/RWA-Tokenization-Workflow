// Orchestration engine: drives the agent pipeline with live Claude executors.
//
// start() launches an async driver that walks the dependency graph, runs each
// agent (executeStage), loops the engineering teams through their auditor, and
// pauses at the human approval gate. The dashboard polls getState() to follow
// along. No client-driven ticks — the driver runs autonomously in-process.

import { readFileSync, writeFileSync } from "node:fs";
import { PIPELINE, AgentStatus, Stage } from "@/lib/agents";
import {
  executeStage,
  auditWork,
  distillOutput,
  discussValidation,
  buildRemediationPlan,
  RemediationPlan,
} from "./executor";
import { getSettings } from "./settings";
import { getInputs, setInputs } from "./inputs";
import { dataFile } from "./datadir";
import * as memo from "./memo";
import * as remediation from "./remediation";
import { hasClaude } from "@/lib/claude";

// the parallel coding teams (Test Team is not one of these)
const CODING_TEAMS = ["team-sc", "team-fe", "team-be"];

const DEPS: Record<string, string[]> = {
  "agent-1": [],
  "agent-1-5": ["agent-1"],
  "agent-2": ["agent-1-5"],
  "agent-3": ["agent-1-5"],
  "agent-3-5": ["agent-2", "agent-3"],
  "team-sc": ["agent-3-5"],
  "team-fe": ["agent-3-5"],
  "team-be": ["agent-3-5"],
  "team-test": ["team-sc", "team-fe", "team-be"],
  "agent-7-5": ["team-test"],
  "agent-8": ["agent-7-5"],
  "agent-9": ["agent-8"],
};

const STAGES = PIPELINE.filter((s) => s.id !== "agent-0");
const label = (id: string) => PIPELINE.find((s) => s.id === id)?.label ?? id;

// Safety cap on the coder/auditor loop. Real LLM calls cost money, so an
// unbounded loop is escalated to the operator at this many iterations rather
// than spinning forever.
const AUDIT_CAP = 5;

export type StageRun = {
  status: AgentStatus;
  startedAt: number | null;
  completedAt: number | null;
  loops: number;
  output?: string;
  note?: string;
};

export type Alert = {
  level: "danger" | "warning" | "info" | "success";
  agent: string;
  msg: string;
  at: number;
};

export type RunState = {
  id: string | null;
  startedAt: number | null;
  // "paused" = interrupted (crash / restart / out of credits) and resumable
  phase: "idle" | "running" | "awaiting-approval" | "complete" | "aborted" | "paused";
  stages: Record<string, StageRun>;
  alerts: Alert[];
  outputs: Record<string, string>;
  live: boolean; // true if running on real Claude executors
};

function blank(): RunState {
  const stages: Record<string, StageRun> = {};
  for (const s of STAGES)
    stages[s.id] = { status: "pending", startedAt: null, completedAt: null, loops: 0 };
  return { id: null, startedAt: null, phase: "idle", stages, alerts: [], outputs: {}, live: false };
}

// --- checkpoint to disk so a run survives a crash / restart / out-of-credits ---
const RUN_FILE = dataFile("run-state.json");
let lastSave = 0;
function save(force = false) {
  const now = Date.now();
  if (!force && now - lastSave < 1500) return; // throttle streaming writes
  lastSave = now;
  try {
    writeFileSync(RUN_FILE, JSON.stringify(STATE));
  } catch {
    /* best effort */
  }
}

function load(): RunState {
  try {
    const s = JSON.parse(readFileSync(RUN_FILE, "utf8")) as RunState;
    // a run that was mid-flight when the process died has no live driver now —
    // mark it resumable so the operator can pick it back up.
    if (s.phase === "running" || s.phase === "awaiting-approval") s.phase = "paused";
    return s;
  } catch {
    return blank();
  }
}

let STATE: RunState = load();
let approvalResolve: (() => void) | null = null;
let revising = false; // a strategy revision is in flight at the gate

// is there saved progress worth resuming?
function hasResumableProgress(): boolean {
  return (
    STATE.phase !== "complete" &&
    STAGES.some((s) => STATE.stages[s.id]?.status === "complete")
  );
}

function alert(level: Alert["level"], agent: string, msg: string) {
  STATE.alerts.unshift({ level, agent, msg, at: Date.now() });
  STATE.alerts = STATE.alerts.slice(0, 40);
}

function depsMet(id: string): boolean {
  return (DEPS[id] || []).every((d) => STATE.stages[d].status === "complete");
}

// startId plus every stage that transitively depends on it (fixpoint over DEPS).
// Used to scope a remediation re-run: changing one stage invalidates everything
// downstream of it, but leaves independent upstream work intact.
function dependentsOf(startId: string): Set<string> {
  const out = new Set<string>([startId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [id, deps] of Object.entries(DEPS)) {
      if (!out.has(id) && deps.some((d) => out.has(d))) {
        out.add(id);
        grew = true;
      }
    }
  }
  return out;
}

// The Final Validation agent's verdict, parsed from its "FINAL: APPROVED/REJECTED" line.
function parseVerdict(): "APPROVED" | "REJECTED" | null {
  const out = STATE.stages["agent-9"]?.output || "";
  const m = out.match(/FINAL:\s*\*{0,2}\s*(APPROVED|REJECTED)/i);
  return m ? (m[1].toUpperCase() as "APPROVED" | "REJECTED") : null;
}

export function getState(): RunState & {
  resumable: boolean;
  verdict: "APPROVED" | "REJECTED" | null;
  remediation: { messages: remediation.ChatTurn[] };
} {
  return {
    ...STATE,
    resumable: hasResumableProgress(),
    verdict: parseVerdict(),
    remediation: { messages: remediation.getRemediation().messages },
  };
}

// Assemble a human-readable report of the run (deal inputs + every agent's
// deliverable) for the operator to save wherever they like.
export function exportReport(): { filename: string; markdown: string } {
  const inp = getInputs();
  const now = new Date();
  const stamp = now.toISOString().slice(0, 16).replace("T", " ");
  let md = `# TokenForge — Tokenization Run\n\n_Generated ${stamp}_\n\n`;
  md += `## Deal inputs\n\n**Property**\n\n`;
  for (const [k, v] of Object.entries(inp.property)) md += `- **${k}:** ${v || "—"}\n`;
  md += `\n**Tokenomics**\n\n`;
  for (const [k, v] of Object.entries(inp.tokenomics)) md += `- **${k}:** ${v}\n`;
  md += `\n**Structure**\n\n`;
  for (const [k, v] of Object.entries(inp.structure)) md += `- **${k}:** ${v || "—"}\n`;
  md += `\n## Agent outputs\n`;
  let any = false;
  for (const s of STAGES) {
    const out = STATE.stages[s.id]?.output;
    if (out) { md += `\n### ${s.label}\n\n${out}\n`; any = true; }
  }
  if (!any) md += `\n_No agent outputs yet — run the pipeline first._\n`;
  if (memo.hasEntries()) {
    md += `\n## Deal Memo (distilled handoff state)\n\n${memo.memoEntriesMarkdown()}\n`;
  }
  const filename = `tokenforge-run-${now.toISOString().slice(0, 10)}.md`;
  return { filename, markdown: md };
}

// Per-stage deliverable text, used by the export-package builder to split each
// agent's output into real files (contracts, code, legal docs, deploy plan).
export function getStageOutputs(): { id: string; label: string; output: string }[] {
  return STAGES.map((s) => ({ id: s.id, label: s.label, output: STATE.stages[s.id]?.output || "" }));
}

export function reset(): RunState {
  approvalResolve = null;
  STATE = blank();
  memo.clearAll(); // fresh run → fresh Deal Memo
  remediation.clearAll(); // fresh run → drop any remediation chat + directives
  save(true); // clears the checkpoint
  return STATE;
}

export function abort(): RunState {
  if (STATE.phase === "idle") return STATE;
  STATE.phase = "aborted";
  if (approvalResolve) {
    approvalResolve();
    approvalResolve = null;
  }
  alert("warning", "Master Operations Manager", "Pipeline aborted by operator.");
  save(true);
  return STATE;
}

export function approve(): RunState {
  if (revising) return STATE; // don't proceed while a revision is mid-flight
  if (approvalResolve) {
    alert("success", label("agent-1-5"), "Strategy approved — proceeding to Legal + Business Dev.");
    STATE.phase = "running";
    approvalResolve();
    approvalResolve = null;
    save(true);
  }
  return STATE;
}

// Operator feedback at the gate: re-run the Tokenization Specialist with the
// requested adjustments and its previous strategy, then hold at the gate again
// so the operator can adjust further or approve. Fire-and-forget — the dashboard
// polls getState() to follow the revised strategy streaming in.
export function revise(feedback: string): RunState {
  const fb = (feedback || "").trim();
  if (!fb) return STATE;
  if (STATE.phase !== "awaiting-approval" || !approvalResolve) return STATE;
  if (revising) return STATE;
  revising = true;
  const run = STATE.stages["agent-1-5"];
  run.status = "running";
  alert("info", label("agent-1-5"), "Revising the strategy from your feedback…");
  save(true);
  void doRevise(fb);
  return STATE;
}

async function doRevise(fb: string): Promise<void> {
  const id = "agent-1-5";
  const run = STATE.stages[id];
  const prev = run.output || "";
  const live = (partial: string) => { run.output = partial; save(); };
  try {
    const extra =
      `The operator reviewed your recommended strategy and requested these adjustments:\n\n${fb}\n\n` +
      `Apply them and re-present the COMPLETE strategy: keep every part that was not called out, change what was ` +
      `asked, and end with the full **Recommended structure** section and the one-line **RECOMMENDED STRATEGY:** ` +
      `summary. Your previous version to revise:\n\n${prev}`;
    const out = await executeStage(id, STATE.outputs, live, extra);
    run.output = out;
    STATE.outputs[id] = out;
    run.status = "blocked";
    alert("warning", label(id), "Revised strategy ready — review, adjust again, or approve.");
  } catch (e) {
    run.status = "blocked";
    alert("danger", label(id), `Revision failed: ${(e as Error).message?.slice(0, 160) || "unknown error"}`);
  } finally {
    revising = false;
    save(true);
  }
}

// Continue an interrupted run: keep completed stages, re-run the rest.
export function resume(): RunState {
  if (STATE.phase === "running") return STATE; // already going
  const rerun: string[] = [];
  for (const s of STAGES) {
    const run = STATE.stages[s.id];
    if (run.status !== "complete") {
      run.status = "pending";
      run.startedAt = null;
      run.completedAt = null;
      run.loops = 0;
      delete run.output;
      delete run.note;
      rerun.push(s.id);
    }
  }
  memo.clearEntries(rerun); // drop memo notes for stages we're about to re-run
  approvalResolve = null;
  STATE.live = hasClaude();
  if (!STATE.live) {
    alert("danger", "Master Operations Manager", "No API key — cannot resume.");
    return STATE;
  }
  STATE.phase = "running";
  if (!STATE.startedAt) STATE.startedAt = Date.now();
  alert("info", "Master Operations Manager", "Resuming — completed stages kept, re-running the rest.");
  save(true);
  void drivePipeline();
  return STATE;
}

// Remediation chat: send the operator's message to the Final Validation agent and
// return the updated transcript. Awaits the full reply (streamed internally), so the
// caller shows a "validator is thinking" state meanwhile.
export async function discuss(message: string): Promise<{ messages: remediation.ChatTurn[] }> {
  const msg = (message || "").trim();
  if (!msg) return { messages: remediation.getRemediation().messages };
  remediation.addOperatorTurn(msg);
  if (!hasClaude()) {
    remediation.addValidatorTurn("_(no API key set — cannot reach the validator)_");
    return { messages: remediation.getRemediation().messages };
  }
  try {
    const reply = await discussValidation(STATE.outputs);
    remediation.addValidatorTurn(reply);
  } catch (e) {
    remediation.addValidatorTurn(`_(could not reach the validator: ${(e as Error).message?.slice(0, 140) || "error"})_`);
  }
  return { messages: remediation.getRemediation().messages };
}

// Apply the agreed fixes: ask the validator for a structured plan, patch the deal
// inputs, store per-agent directives, reset the affected stage + its dependents,
// and re-run the pipeline so the validator re-validates the corrected work.
export async function applyRemediation(): Promise<{
  state: ReturnType<typeof getState>;
  plan: RemediationPlan | null;
  error?: string;
}> {
  if (STATE.phase === "running") return { state: getState(), plan: null, error: "A run is already in progress." };
  if (!hasClaude()) {
    alert("danger", "Master Operations Manager", "No API key — cannot apply remediation.");
    return { state: getState(), plan: null, error: "No API key." };
  }
  if (!STATE.stages["agent-9"]?.output) {
    return { state: getState(), plan: null, error: "Run the pipeline to a verdict before remediating." };
  }
  STATE.live = true;
  let plan: RemediationPlan;
  try {
    plan = await buildRemediationPlan(STATE.outputs);
  } catch (e) {
    const error = `Could not build the fix plan: ${(e as Error).message?.slice(0, 140) || "error"}`;
    alert("danger", "Master Operations Manager", error);
    return { state: getState(), plan: null, error };
  }
  if (Object.keys(plan.inputChanges).length) {
    setInputs(plan.inputChanges as Parameters<typeof setInputs>[0]);
  }
  remediation.setDirectives(plan.directives);

  const affected = dependentsOf(plan.restartFrom);
  const rerun: string[] = [];
  for (const s of STAGES) {
    if (!affected.has(s.id)) continue;
    const run = STATE.stages[s.id];
    run.status = "pending";
    run.startedAt = null;
    run.completedAt = null;
    run.loops = 0;
    delete run.output;
    delete run.note;
    rerun.push(s.id);
  }
  memo.clearEntries(rerun);
  approvalResolve = null;
  STATE.phase = "running";
  if (!STATE.startedAt) STATE.startedAt = Date.now();
  alert(
    "info",
    "Master Operations Manager",
    `Remediation applied — re-running ${rerun.length} stage(s) from ${label(plan.restartFrom)}. ${plan.summary}`
  );
  save(true);
  void drivePipeline();
  return { state: getState(), plan };
}

export function start(): RunState {
  reset();
  STATE.id = `run_${Date.now().toString(36)}`;
  STATE.startedAt = Date.now();
  STATE.phase = "running";
  STATE.live = hasClaude();
  alert(
    "info",
    "Master Operations Manager",
    STATE.live
      ? "Pipeline started on live Claude executors. Monitoring all agents."
      : "Pipeline started, but no ANTHROPIC_API_KEY is set — agents cannot run. Add the key to .env.local."
  );
  if (!STATE.live) {
    STATE.phase = "idle";
    return STATE;
  }
  save(true);
  // Fire-and-forget driver; the dashboard polls getState().
  void drivePipeline();
  return STATE;
}

async function runOneStage(s: Stage): Promise<void> {
  const run = STATE.stages[s.id];
  run.status = "running";
  run.startedAt = Date.now();
  alert("info", s.label, "Started.");
  save(true);
  // live-stream the agent's output into run.output; throttled-save as it grows
  const live = (partial: string) => { run.output = partial; save(); };
  // a remediation directive (set by applyRemediation) is injected into this agent's
  // first-pass prompt so the re-run incorporates the operator's agreed fixes
  const directive = remediation.getDirective(s.id);
  const fix = directive
    ? `OPERATOR REMEDIATION DIRECTIVE (from the validation review): ${directive}\n\n` +
      `Apply this directive and reproduce your full deliverable accordingly.`
    : undefined;
  try {
    if (s.team) {
      let work = await executeStage(s.id, STATE.outputs, live, fix);
      let clean = false;
      let summary = "";
      while (!clean && run.loops < AUDIT_CAP && STATE.phase === "running") {
        const verdict = await auditWork(s.id, work);
        clean = verdict.clean;
        summary = verdict.summary;
        if (!clean) {
          run.loops += 1;
          run.status = "looping";
          alert("info", s.label, `Auditor flagged: ${summary} — coder loop #${run.loops}.`);
          work = await executeStage(
            s.id,
            STATE.outputs,
            live,
            `The auditor flagged the following blocking issue(s): ${summary}. Fix them and reproduce the full deliverable.`
          );
        }
      }
      if (!clean) alert("warning", s.label, `Hit audit cap (${AUDIT_CAP} loops) — escalating to operator.`);
      run.output = work;
      run.note = summary;
      STATE.outputs[s.id] = work;
    } else {
      const out = await executeStage(s.id, STATE.outputs, live, fix);
      run.output = out;
      STATE.outputs[s.id] = out;
      if (s.humanGate) {
        run.status = "blocked";
        STATE.phase = "awaiting-approval";
        alert("warning", s.label, "Strategy ready — awaiting your approval.");
        await new Promise<void>((resolve) => {
          approvalResolve = resolve;
        });
        if ((STATE.phase as RunState["phase"]) === "aborted") return;
      }
    }
    // An empty deliverable is a failure, not a completion (e.g. the model spent
    // its budget on thinking and returned no text). Flag it so the run pauses and
    // Resume re-runs just this stage rather than shipping an empty doc downstream.
    if (!run.output || !run.output.trim()) {
      run.status = "failed";
      alert("danger", s.label, "Produced no output — Resume to re-run this stage.");
      save(true);
      return;
    }
    // Distill this deliverable into the rolling Deal Memo BEFORE marking the
    // stage complete, so a dependent that becomes eligible the instant this
    // status flips reads the compact note rather than racing ahead and falling
    // back to the full output.
    try {
      const note = await distillOutput(s.label, run.output || "");
      if (note) memo.setEntry(s.id, s.label, note);
    } catch {
      /* memo is best-effort; the run continues regardless */
    }
    run.status = "complete";
    run.completedAt = Date.now();
    alert("success", s.label, "Output confirmed and handed off.");
    save(true); // durable checkpoint: this stage's work is banked
  } catch (e) {
    run.status = "failed";
    alert("danger", s.label, `Failed: ${(e as Error).message?.slice(0, 160) || "unknown error"}`);
    save(true);
  }
}

async function drivePipeline(): Promise<void> {
  const started = new Set<string>();
  const active = new Set<Promise<void>>();
  const track = (p: Promise<void>) => {
    active.add(p);
    p.finally(() => active.delete(p));
    return p;
  };

  const codingTeamBusy = () =>
    CODING_TEAMS.some((id) => started.has(id) && STATE.stages[id].status !== "complete");

  while (STATE.phase === "running" || STATE.phase === "awaiting-approval") {
    const perf = getSettings().perfMode;
    for (const s of STAGES) {
      const run = STATE.stages[s.id];
      if (!started.has(s.id) && run.status === "pending" && depsMet(s.id)) {
        // Performance mode: run the coding teams one at a time (fewer concurrent
        // live streams to render) instead of all three in parallel.
        if (perf && CODING_TEAMS.includes(s.id) && codingTeamBusy()) continue;
        started.add(s.id);
        track(runOneStage(s));
      }
    }
    if (active.size === 0) break;
    await Promise.race([...active]);
  }

  if (STATE.phase === "aborted") {
    save(true);
    return;
  }
  if (STAGES.every((s) => STATE.stages[s.id].status === "complete")) {
    STATE.phase = "complete";
    remediation.clearDirectives(); // re-run done — directives consumed, don't leak into a later resume
    alert("success", label("agent-9"), "All stages complete. System is production-ready.");
  } else if (STAGES.some((s) => STATE.stages[s.id].status === "failed")) {
    // Interrupted (e.g. out of API credits). Progress is saved — Resume to
    // continue from here after topping up / freeing resources.
    STATE.phase = "paused";
    alert("warning", "Master Operations Manager", "Paused — progress saved. Resume to continue from where it stopped.");
  }
  save(true);
}
