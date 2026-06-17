// Orchestration engine: drives the agent pipeline with live Claude executors.
//
// start() launches an async driver that walks the dependency graph, runs each
// agent (executeStage), loops the engineering teams through their auditor, and
// pauses at the human approval gate. The dashboard polls getState() to follow
// along. No client-driven ticks — the driver runs autonomously in-process.

import { PIPELINE, AgentStatus, Stage } from "@/lib/agents";
import { executeStage, auditWork } from "./executor";
import { getSettings } from "./settings";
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
  phase: "idle" | "running" | "awaiting-approval" | "complete" | "aborted";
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

let STATE: RunState = blank();
let approvalResolve: (() => void) | null = null;

function alert(level: Alert["level"], agent: string, msg: string) {
  STATE.alerts.unshift({ level, agent, msg, at: Date.now() });
  STATE.alerts = STATE.alerts.slice(0, 40);
}

function depsMet(id: string): boolean {
  return (DEPS[id] || []).every((d) => STATE.stages[d].status === "complete");
}

export function getState(): RunState {
  return STATE;
}

export function reset(): RunState {
  approvalResolve = null;
  STATE = blank();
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
  return STATE;
}

export function approve(): RunState {
  if (approvalResolve) {
    alert("success", label("agent-1-5"), "Strategy approved — proceeding to Legal + Business Dev.");
    STATE.phase = "running";
    approvalResolve();
    approvalResolve = null;
  }
  return STATE;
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
  // Fire-and-forget driver; the dashboard polls getState().
  void drivePipeline();
  return STATE;
}

async function runOneStage(s: Stage): Promise<void> {
  const run = STATE.stages[s.id];
  run.status = "running";
  run.startedAt = Date.now();
  alert("info", s.label, "Started.");
  // live-stream the agent's output into run.output as it's generated
  const live = (partial: string) => { run.output = partial; };
  try {
    if (s.team) {
      let work = await executeStage(s.id, STATE.outputs, live);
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
      const out = await executeStage(s.id, STATE.outputs, live);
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
    run.status = "complete";
    run.completedAt = Date.now();
    alert("success", s.label, "Output confirmed and handed off.");
  } catch (e) {
    run.status = "failed";
    alert("danger", s.label, `Failed: ${(e as Error).message?.slice(0, 160) || "unknown error"}`);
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

  if (STATE.phase === "aborted") return;
  if (STAGES.every((s) => STATE.stages[s.id].status === "complete")) {
    STATE.phase = "complete";
    alert("success", label("agent-9"), "All stages complete. System is production-ready.");
  } else if (STAGES.some((s) => STATE.stages[s.id].status === "failed")) {
    STATE.phase = "idle";
    alert("danger", "Master Operations Manager", "Pipeline halted — a stage failed. Reset to retry.");
  }
}
