"use client";

import { useEffect, useMemo, useState } from "react";
import { PIPELINE, STATUS_META, AgentStatus, Stage } from "@/lib/agents";

// A lightweight client-side simulation so the dashboard is alive out of the box.
// Replace `useSimulation` with a real data feed (websocket / polling) when the
// agent orchestration backend is wired up.
function useSimulation() {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds
  const [statuses, setStatuses] = useState<Record<string, AgentStatus>>({});
  const [loops, setLoops] = useState<Record<string, number>>({});

  // ordered worker stages (skip the master manager which is always "running")
  const order = useMemo(() => PIPELINE.filter((s) => s.id !== "agent-0"), []);

  function reset() {
    setRunning(false);
    setElapsed(0);
    setStatuses({});
    setLoops({});
  }

  function start() {
    reset();
    setRunning(true);
  }

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  // advance the simulated pipeline roughly every 2.2s
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setStatuses((prev) => {
        const next = { ...prev };
        const idx = order.findIndex(
          (s) => next[s.id] !== "complete"
        );
        if (idx === -1) {
          setRunning(false);
          return prev;
        }
        const s = order[idx];
        const cur = next[s.id];
        // engineering teams and tokenomics show a loop before completing
        const loopable = s.team || s.id === "agent-3-5" || s.id === "agent-7-5";
        if (!cur) {
          next[s.id] = "running";
        } else if (cur === "running" && loopable) {
          next[s.id] = "looping";
          setLoops((l) => ({ ...l, [s.id]: (l[s.id] || 0) + 1 }));
        } else {
          next[s.id] = "complete";
        }
        return next;
      });
    }, 2200);
    return () => clearInterval(t);
  }, [running, order]);

  return { running, elapsed, statuses, loops, start, reset };
}

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function PipelineView() {
  const sim = useSimulation();

  const completed = PIPELINE.filter(
    (s) => s.id !== "agent-0" && sim.statuses[s.id] === "complete"
  ).length;
  const total = PIPELINE.length - 1;

  return (
    <div className="space-y-6">
      {/* control row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Pipeline</h2>
          <p className="text-sm text-muted">
            {completed}/{total} stages complete
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-border bg-panel px-3 py-2 font-mono text-sm tabular-nums">
            <span className="text-muted text-xs mr-2">elapsed</span>
            {fmt(sim.elapsed)}
          </div>
          {!sim.running ? (
            <button
              onClick={sim.start}
              className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-colors"
            >
              Start run
            </button>
          ) : (
            <button
              onClick={sim.reset}
              className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors"
            >
              Stop
            </button>
          )}
        </div>
      </div>

      {/* master manager banner */}
      <MasterCard running={sim.running} />

      {/* pipeline list */}
      <div className="space-y-2">
        {PIPELINE.filter((s) => s.id !== "agent-0").map((s) => (
          <AgentRow
            key={s.id}
            stage={s}
            status={sim.statuses[s.id] || "pending"}
            loops={sim.loops[s.id] || 0}
          />
        ))}
      </div>
    </div>
  );
}

function MasterCard({ running }: { running: boolean }) {
  const master = PIPELINE.find((s) => s.id === "agent-0")!;
  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-panel to-bg p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={`mt-1.5 h-2 w-2 rounded-full ${
              running ? "bg-success dot-live" : "bg-muted"
            }`}
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-medium">{master.label}</h3>
              <span className="text-[10px] uppercase tracking-wider text-muted border border-border rounded px-1.5 py-0.5">
                oversight
              </span>
            </div>
            <p className="text-xs text-muted mt-1 max-w-2xl leading-relaxed">
              {master.summary}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted">{running ? "Monitoring" : "Idle"}</p>
        </div>
      </div>
    </div>
  );
}

function AgentRow({
  stage,
  status,
  loops,
}: {
  stage: Stage;
  status: AgentStatus;
  loops: number;
}) {
  const [open, setOpen] = useState(false);
  const meta = STATUS_META[status];
  const live = status === "running" || status === "looping";

  return (
    <div className="rounded-xl border border-border bg-panel hover:border-border-light transition-colors">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-4 px-4 py-3 text-left"
      >
        <span className={`h-2 w-2 rounded-full ${meta.dot} ${live ? "dot-live" : ""}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{stage.label}</span>
            {stage.humanGate && (
              <span className="text-[10px] text-warning border border-warning/40 rounded px-1.5 py-0.5">
                approval gate
              </span>
            )}
            {stage.ponytail && stage.ponytail !== "off" && (
              <span className="text-[10px] text-info border border-info/40 rounded px-1.5 py-0.5">
                ponytail {stage.ponytail}
              </span>
            )}
          </div>
          <span className="text-xs text-muted">{stage.role}</span>
        </div>
        {loops > 0 && (
          <span className="text-[11px] text-info font-mono">loop ×{loops}</span>
        )}
        <span className={`text-xs ${meta.color}`}>{meta.label}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/60">
          <p className="text-xs text-muted-light leading-relaxed mb-3">{stage.summary}</p>
          {stage.team && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-muted">{stage.team.manager}</span>
              <span className="text-muted">·</span>
              {stage.team.members.map((m) => (
                <span
                  key={m}
                  className="text-[11px] border border-border rounded px-1.5 py-0.5 text-muted-light"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
          <div className="mt-3 flex gap-4 text-[11px] text-muted">
            <span>expected ~{stage.expectedMin}m</span>
            <span>flag at {stage.flagAtMin}m</span>
          </div>
        </div>
      )}
    </div>
  );
}
