"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PIPELINE, AgentStatus } from "@/lib/agents";

type StageRun = {
  status: AgentStatus;
  startedAt: number | null;
  completedAt: number | null;
  loops: number;
  output?: string;
  note?: string;
};
type Alert = { level: string; agent: string; msg: string; at: number };
type RunState = {
  startedAt: number | null;
  phase: "idle" | "running" | "awaiting-approval" | "complete" | "aborted" | "paused";
  stages: Record<string, StageRun>;
  resumable?: boolean;
  alerts: Alert[];
};

// The screens shown in the build room — the code-producing stages.
const SCREENS = ["team-sc", "team-fe", "team-be", "team-test", "agent-7-5", "agent-9"];
const UPSTREAM = ["agent-1", "agent-1-5", "agent-2", "agent-3", "agent-3-5"];
const label = (id: string) => PIPELINE.find((s) => s.id === id)?.label ?? id;

async function post(action: string) {
  const res = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  return res.json();
}

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

const DOT: Record<AgentStatus, string> = {
  pending: "bg-[#333]",
  running: "bg-[#00ff7b]",
  looping: "bg-[#f5a623]",
  blocked: "bg-[#f5a623]",
  overdue: "bg-[#ff4d4f]",
  complete: "bg-[#0cce6b]",
  failed: "bg-[#ff4d4f]",
};

export default function HackerDashboard({ viewOnly }: { viewOnly?: boolean } = {}) {
  const [state, setState] = useState<RunState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/run");
    if (res.ok) setState(await res.json());
  }, []);

  useEffect(() => { load(); }, [load]);

  // poll fast for a smooth live-typing effect
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (state?.phase === "running" || state?.phase === "awaiting-approval") {
      timer.current = setInterval(load, 700);
    }
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [state?.phase, load]);

  useEffect(() => {
    const t = setInterval(() => {
      if (state?.startedAt && state.phase !== "idle" && state.phase !== "complete") {
        setElapsed(Math.floor((Date.now() - state.startedAt) / 1000));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [state?.startedAt, state?.phase]);

  const stages = state?.stages || {};
  const running = state?.phase === "running" || state?.phase === "awaiting-approval";
  const done = PIPELINE.filter((s) => s.id !== "agent-0" && stages[s.id]?.status === "complete").length;

  return (
    <div className="space-y-4">
      {/* header bar */}
      <div className="rounded-lg border border-[#1c2a1c] bg-black term px-4 py-3 flex flex-wrap items-center gap-4 scanlines">
        <span className="text-[#00ff7b] text-sm font-semibold tracking-wider">rwa://build-room</span>
        <span className="text-[#3a3a3a]">|</span>
        <span className="text-xs text-[#00ff7b]/70">
          phase <span className="text-[#00ff7b]">{state?.phase ?? "idle"}</span>
        </span>
        <span className="text-xs text-[#00ff7b]/70">
          stages <span className="text-[#00ff7b]">{done}/{PIPELINE.length - 1}</span>
        </span>
        <span className="text-xs text-[#00ff7b]/70 tabular-nums">
          uptime <span className="text-[#00ff7b]">{fmt(elapsed)}</span>
        </span>
        {viewOnly ? (
          <span className="ml-auto text-[11px] text-[#00ff7b]/40">view-only · control from Pipeline</span>
        ) : (
          <div className="ml-auto flex gap-2">
            {running ? (
              <button
                onClick={async () => setState(await post("reset"))}
                className="text-xs border border-[#ff4d4f]/50 text-[#ff4d4f] rounded px-3 py-1 hover:bg-[#ff4d4f]/10 transition-colors"
              >
                ◼ stop
              </button>
            ) : state?.resumable ? (
              <button
                onClick={async () => setState(await post("resume"))}
                className="text-xs border border-[#f5a623]/60 text-[#f5a623] rounded px-3 py-1 hover:bg-[#f5a623]/10 transition-colors"
              >
                ▶ resume
              </button>
            ) : (
              <button
                onClick={async () => { setElapsed(0); setState(await post("start")); }}
                className="text-xs border border-[#0cce6b]/50 text-[#0cce6b] rounded px-3 py-1 hover:bg-[#0cce6b]/10 transition-colors"
              >
                ▶ start run
              </button>
            )}
          </div>
        )}
      </div>

      {/* approval gate */}
      {state?.phase === "awaiting-approval" && (
        <div className="rounded-lg border border-[#f5a623]/40 bg-[#f5a623]/10 term px-4 py-2 flex items-center justify-between">
          <span className="text-xs text-[#f5a623]">&gt; tokenization specialist awaiting operator approval…</span>
          {viewOnly ? (
            <span className="text-[11px] text-[#f5a623]/60">approve from Pipeline</span>
          ) : (
            <button
              onClick={async () => setState(await post("approve"))}
              className="text-xs bg-[#f5a623] text-black rounded px-3 py-1 font-medium"
            >
              approve strategy
            </button>
          )}
        </div>
      )}

      {/* upstream reasoning agents — compact status strip */}
      <div className="flex flex-wrap gap-2">
        {UPSTREAM.map((id) => {
          const st = stages[id]?.status || "pending";
          return (
            <span key={id} className="term text-[11px] flex items-center gap-1.5 border border-[#1c2a1c] bg-black rounded px-2 py-1 text-[#00ff7b]/80">
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[st]} ${st === "running" || st === "looping" ? "dot-live" : ""}`} />
              {label(id)}
            </span>
          );
        })}
      </div>

      {/* the screens */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {SCREENS.map((id) => (
          <Screen key={id} id={id} run={stages[id]} />
        ))}
      </div>

      {/* system log */}
      <SystemLog alerts={state?.alerts || []} />
    </div>
  );
}

function Screen({ id, run }: { id: string; run?: StageRun }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const status = run?.status || "pending";
  const active = status === "running" || status === "looping";
  const text = run?.output || "";

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);

  return (
    <div className="rounded-lg border border-[#1c2a1c] bg-black overflow-hidden flex flex-col h-64">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[#1c2a1c] bg-[#060a06]">
        <span className={`h-2 w-2 rounded-full ${DOT[status]} ${active ? "dot-live" : ""}`} />
        <span className="term text-[11px] text-[#00ff7b] truncate">{label(id)}</span>
        {run && run.loops > 0 && <span className="term text-[10px] text-[#f5a623] ml-auto">loop×{run.loops}</span>}
        <span className={`term text-[10px] ${run && run.loops > 0 ? "" : "ml-auto"} text-[#00ff7b]/50`}>{status}</span>
      </div>
      <div ref={bodyRef} className="term text-[10.5px] leading-relaxed text-[#33ff99] p-2.5 overflow-y-auto flex-1 whitespace-pre-wrap scanlines">
        {text ? (
          <>
            {text}
            {active && <span className="caret" />}
          </>
        ) : (
          <span className="text-[#1f4a2f]">
            {status === "pending" ? "// idle — awaiting upstream" : active ? "▌" : "// no output"}
            {active && <span className="caret" />}
          </span>
        )}
      </div>
    </div>
  );
}

function SystemLog({ alerts }: { alerts: Alert[] }) {
  const color: Record<string, string> = {
    danger: "text-[#ff4d4f]",
    warning: "text-[#f5a623]",
    info: "text-[#33ff99]/70",
    success: "text-[#0cce6b]",
  };
  return (
    <div className="rounded-lg border border-[#1c2a1c] bg-black term h-36 overflow-y-auto p-3 scanlines">
      <div className="text-[10px] text-[#00ff7b]/50 mb-1.5">// system log — master operations manager</div>
      {alerts.length === 0 ? (
        <div className="text-[11px] text-[#1f4a2f]">&gt; standing by…</div>
      ) : (
        alerts.map((a, i) => (
          <div key={i} className={`text-[11px] ${color[a.level] || "text-[#33ff99]"}`}>
            <span className="text-[#00ff7b]/40">&gt; </span>
            [{a.agent}] {a.msg}
          </div>
        ))
      )}
    </div>
  );
}
