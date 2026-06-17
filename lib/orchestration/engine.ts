// Orchestration engine: the state machine that drives the agent pipeline.
//
// This phase ships the full control flow — sequencing, parallel coding teams,
// the human approval gate, coder/auditor loops, the one-pass security gate, and
// SLA alerting — with `runStage` as the single seam where real agent executors
// get wired in. Swap the simulated `runStage` for live agent calls and the rest
// of the engine (and the whole dashboard) keeps working unchanged.

import { PIPELINE, AgentStatus, Stage } from "@/lib/agents";

// dependency graph (which stages must complete before a stage can start)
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
const byId = (id: string) => STAGES.find((s) => s.id === id)!;
const isLoopable = (s: Stage) => !!s.team || s.id === "agent-3-5" || s.id === "agent-7-5";

export type StageRun = {
  status: AgentStatus;
  startedAt: number | null;
  completedAt: number | null;
  loops: number;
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
  beats: number;
};

function blank(): RunState {
  const stages: Record<string, StageRun> = {};
  for (const s of STAGES)
    stages[s.id] = { status: "pending", startedAt: null, completedAt: null, loops: 0 };
  return { id: null, startedAt: null, phase: "idle", stages, alerts: [], beats: 0 };
}

// module-level singleton — one run at a time for this control plane
let STATE: RunState = blank();

function alert(level: Alert["level"], agent: string, msg: string) {
  STATE.alerts.unshift({ level, agent, msg, at: Date.now() });
  STATE.alerts = STATE.alerts.slice(0, 30);
}

function depsMet(id: string): boolean {
  return (DEPS[id] || []).every((d) => STATE.stages[d].status === "complete");
}

export function getState(): RunState {
  return STATE;
}

export function start(): RunState {
  STATE = blank();
  STATE.id = `run_${Date.now().toString(36)}`;
  STATE.startedAt = Date.now();
  STATE.phase = "running";
  alert("info", "Master Operations Manager", "Pipeline started. Monitoring all agents.");
  return STATE;
}

export function reset(): RunState {
  STATE = blank();
  return STATE;
}

export function abort(): RunState {
  if (STATE.phase === "idle") return STATE;
  STATE.phase = "aborted";
  alert("warning", "Master Operations Manager", "Pipeline aborted by operator. State snapshot retained.");
  return STATE;
}

// operator approves the human gate (Tokenization Specialist)
export function approve(): RunState {
  const gate = STATE.stages["agent-1-5"];
  if (gate.status === "blocked") {
    gate.status = "complete";
    gate.completedAt = Date.now();
    STATE.phase = "running";
    alert("success", "Tokenization Specialist", "Strategy approved by operator. Handing off to Legal + Business Dev.");
  }
  return STATE;
}

// The seam for real agents. Returns whether the stage produced a clean result
// this beat. The simulated version makes loopable stages cycle 1–3 times.
function runStage(s: Stage, run: StageRun): boolean {
  if (!isLoopable(s)) return true;
  const target = ((s.id.charCodeAt(s.id.length - 1) % 3) + 1); // 1..3 loops
  if (run.loops < target) {
    run.loops += 1;
    return false;
  }
  return true;
}

// advance the pipeline by one beat
export function tick(): RunState {
  if (STATE.phase !== "running") return STATE;
  STATE.beats += 1;
  const now = Date.now();

  for (const s of STAGES) {
    const run = STATE.stages[s.id];

    if (run.status === "pending" && depsMet(s.id)) {
      // human approval gate
      if (s.humanGate) {
        run.status = "blocked";
        run.startedAt = now;
        alert("warning", s.label, "Awaiting operator approval before proceeding.");
        STATE.phase = "awaiting-approval";
        continue;
      }
      run.status = "running";
      run.startedAt = now;
      continue;
    }

    if (run.status === "running" || run.status === "looping") {
      const clean = runStage(s, run);
      if (!clean) {
        run.status = "looping";
        if (s.id === "team-sc" && run.loops === 2)
          alert("danger", s.label, `Auditor flagged a finding — coder loop #${run.loops}. Watching closely.`);
      } else {
        run.status = "complete";
        run.completedAt = now;
        alert("success", s.label, "Output confirmed and handed off.");
      }
    }
  }

  // SLA check: flag stages running past their flag threshold (scaled: 1 beat ~ 1 min)
  for (const s of STAGES) {
    const run = STATE.stages[s.id];
    if ((run.status === "running" || run.status === "looping") && run.startedAt) {
      const beatsRunning = STATE.beats - Math.round((run.startedAt - (STATE.startedAt || now)) / 1000);
      if (beatsRunning > s.flagAtMin) {
        alert("warning", s.label, `Exceeded ${s.flagAtMin}m expected window.`);
      }
    }
  }

  if (STATES_ALL_COMPLETE()) {
    STATE.phase = "complete";
    alert("success", "Final Validation Agent", "All stages complete. System is production-ready.");
  }
  return STATE;
}

function STATES_ALL_COMPLETE(): boolean {
  return STAGES.every((s) => STATE.stages[s.id].status === "complete");
}
