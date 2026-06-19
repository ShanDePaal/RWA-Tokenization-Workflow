"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PIPELINE, STATUS_META, AgentStatus, Stage } from "@/lib/agents";

type StageRun = {
  status: AgentStatus;
  startedAt: number | null;
  completedAt: number | null;
  loops: number;
  output?: string;
  note?: string;
};
type ChatTurn = { role: "operator" | "validator"; text: string; at: number };
type RunState = {
  id: string | null;
  startedAt: number | null;
  phase: "idle" | "running" | "awaiting-approval" | "complete" | "aborted" | "paused";
  stages: Record<string, StageRun>;
  live?: boolean;
  resumable?: boolean;
  verdict?: "APPROVED" | "REJECTED" | null;
  remediation?: { messages: ChatTurn[] };
};

async function post(action: string, extra?: Record<string, unknown>) {
  const res = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
  });
  return res.json();
}

type SaveApi = {
  saveFile?: (name: string, content: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  savePdf?: (name: string, base64: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  saveZip?: (name: string, base64: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
};

// Export the final report — a synthesized PDF (executive summary, what was done,
// key decisions + rationale, risks/commentary). Native "save where you like"
// dialog in the desktop app, browser download otherwise.
async function exportRun(): Promise<string> {
  try {
    const res = await fetch("/api/export");
    if (!res.ok) return "Could not build the report — try again.";
    const { filename, base64 } = await res.json();
    const rwa = (window as unknown as { rwa?: SaveApi }).rwa;
    if (rwa?.savePdf) {
      const r = await rwa.savePdf(filename, base64);
      if (r.canceled) return "";
      return r.ok && r.path ? `Saved to ${r.path}` : "Could not save.";
    }
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/pdf" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    return `Downloaded ${filename}`;
  } catch {
    return "Could not build the report — try again.";
  }
}

// Export the full handover package as a .zip (report + contracts + frontend +
// backend + legal PDFs + deployment). Same native-save / browser-download split.
async function exportPackage(): Promise<string> {
  try {
    const res = await fetch("/api/export/package");
    if (!res.ok) return "Could not build the package — try again.";
    const { filename, base64 } = await res.json();
    const rwa = (window as unknown as { rwa?: SaveApi }).rwa;
    if (rwa?.saveZip) {
      const r = await rwa.saveZip(filename, base64);
      if (r.canceled) return "";
      return r.ok && r.path ? `Saved to ${r.path}` : "Could not save.";
    }
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    return `Downloaded ${filename}`;
  } catch {
    return "Could not build the package — try again.";
  }
}

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function PipelineView() {
  const [state, setState] = useState<RunState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [exportMsg, setExportMsg] = useState("");
  const [feedback, setFeedback] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/run");
    if (res.ok) setState(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // poll while the engine drives itself
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (state?.phase === "running" || state?.phase === "awaiting-approval") {
      timer.current = setInterval(load, 2000);
    }
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [state?.phase, load]);

  useEffect(() => {
    const t = setInterval(() => {
      if (state?.startedAt && state.phase !== "complete" && state.phase !== "idle") {
        setElapsed(Math.floor((Date.now() - state.startedAt) / 1000));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [state?.startedAt, state?.phase]);

  const stages = state?.stages || {};
  const total = PIPELINE.length - 1;
  const completed = PIPELINE.filter(
    (s) => s.id !== "agent-0" && stages[s.id]?.status === "complete"
  ).length;
  const running = state?.phase === "running" || state?.phase === "awaiting-approval";
  // a strategy revision is streaming back at the gate
  const reviseBusy = state?.phase === "awaiting-approval" && stages["agent-1-5"]?.status === "running";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Pipeline</h2>
          <p className="text-sm text-muted">{completed}/{total} stages complete</p>
          {exportMsg && <p className="text-xs text-success mt-1">{exportMsg}</p>}
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-border bg-panel px-3 py-2 font-mono text-sm tabular-nums">
            <span className="text-muted text-xs mr-2">elapsed</span>
            {fmt(elapsed)}
          </div>
          {completed > 0 && (
            <>
              <button
                onClick={async () => { setExportMsg("Generating report — synthesizing, ~1 min…"); setExportMsg(await exportRun()); }}
                className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors"
                title="Generate the final report as a PDF (executive summary, what was done, key decisions) and save it where you choose"
              >
                Export report
              </button>
              <button
                onClick={async () => { setExportMsg("Packaging…"); setExportMsg(await exportPackage()); }}
                className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors"
                title="Save the full handover package: contracts, legal PDFs, frontend, backend, deployment"
              >
                Export package (.zip)
              </button>
            </>
          )}
          {state?.phase === "complete" && state?.verdict && (
            <button
              onClick={() => {
                document.getElementById("remediation-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
                setTimeout(() => document.getElementById("remediation-input")?.focus(), 400);
              }}
              className="rounded-lg border border-warning/60 text-warning hover:bg-warning/10 text-sm font-medium px-4 py-2 transition-colors"
              title="Open the chat with the Final Validation agent to discuss and apply the report's recommended fixes"
            >
              Discuss fixes with Validator
            </button>
          )}
          {running ? (
            <button
              onClick={async () => setState(await post("reset"))}
              className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors"
            >
              Stop
            </button>
          ) : state?.resumable ? (
            <>
              <button
                onClick={async () => setState(await post("resume"))}
                className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-colors"
              >
                Resume
              </button>
              <button
                onClick={async () => { setState(await post("reset")); setElapsed(0); }}
                className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors"
              >
                Start over
              </button>
            </>
          ) : (
            <button
              onClick={async () => { const s = await post("start"); setState(s); setElapsed(0); }}
              className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-colors"
            >
              {state?.phase === "complete" ? "Run again" : "Start run"}
            </button>
          )}
        </div>
      </div>

      <MasterCard running={running} phase={state?.phase} />

      {/* interrupted / resumable banner */}
      {!running && state?.resumable && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 p-4 flex items-center justify-between gap-4">
          <p className="text-sm text-accent-hover">
            {state.phase === "paused"
              ? "Run interrupted — your progress is saved. Resume to continue from where it stopped."
              : "Saved progress found. Resume to continue, or start over."}
          </p>
          <button
            onClick={async () => setState(await post("resume"))}
            className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-opacity whitespace-nowrap"
          >
            Resume
          </button>
        </div>
      )}

      {/* approval gate — approve as-is, or describe adjustments and the Specialist revises */}
      {state?.phase === "awaiting-approval" && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 space-y-3">
          <p className="text-sm text-warning">
            Tokenization Specialist is awaiting your approval to proceed to Legal + Business Dev.
            Expand its row below to read the strategy — then approve it, or describe any adjustments
            and it will revise the whole strategy for you.
          </p>
          <textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={3}
            disabled={reviseBusy}
            placeholder="Optional — describe any changes: token standard, chain, fees, investor terms, raise target, governance, deal structure… The Specialist applies them and re-presents the full strategy. You can adjust as many times as you like before approving."
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-white outline-none focus:border-warning transition-colors resize-none disabled:opacity-50"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={async () => {
                if (!feedback.trim()) return;
                const s = await post("revise", { feedback });
                setState(s);
                setFeedback("");
              }}
              disabled={reviseBusy || !feedback.trim()}
              className="rounded-lg border border-warning/60 text-warning hover:bg-warning/10 text-sm font-medium px-4 py-2 transition-colors disabled:opacity-40"
            >
              {reviseBusy ? "Revising…" : "Request changes"}
            </button>
            <button
              onClick={async () => setState(await post("approve"))}
              disabled={reviseBusy}
              className="rounded-lg bg-warning hover:opacity-90 text-black text-sm font-medium px-4 py-2 transition-opacity disabled:opacity-40"
            >
              Approve strategy
            </button>
            <span className="text-[11px] text-muted">
              {reviseBusy ? "Reworking the strategy — watch it stream in the Specialist row." : "Adjust as many times as needed before approving."}
            </span>
          </div>
        </div>
      )}

      {/* remediation — discuss the validation verdict, then apply fixes & re-run */}
      {state?.phase === "complete" && state.verdict && (
        <RemediationPanel state={state} setState={setState} reload={load} />
      )}

      <div className="space-y-2">
        {PIPELINE.filter((s) => s.id !== "agent-0").map((s) => (
          <AgentRow
            key={s.id}
            stage={s}
            run={stages[s.id] || { status: "pending", startedAt: null, completedAt: null, loops: 0 }}
          />
        ))}
      </div>
    </div>
  );
}

// After a run completes, the operator can chat with the Final Validation agent
// about its red flags, then auto-route the agreed fixes back to the relevant
// agents and re-run. Mirrors the approval-gate panel above.
function RemediationPanel({
  state,
  setState,
  reload,
}: {
  state: RunState;
  setState: (s: RunState) => void;
  reload: () => Promise<void>;
}) {
  const [msg, setMsg] = useState("");
  const [thinking, setThinking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [planMsg, setPlanMsg] = useState("");
  const messages = state.remediation?.messages || [];
  const rejected = state.verdict === "REJECTED";

  const send = async () => {
    const text = msg.trim();
    if (!text || thinking || applying) return;
    setMsg("");
    setThinking(true);
    try {
      await post("discuss", { message: text });
      await reload();
    } finally {
      setThinking(false);
    }
  };

  const apply = async () => {
    if (applying || thinking) return;
    setApplying(true);
    setPlanMsg("Building the fix plan and re-running the affected stages…");
    try {
      const res = (await post("applyRemediation")) as {
        state?: RunState;
        plan?: { summary: string };
        error?: string;
      };
      if (res.error) {
        setPlanMsg(res.error);
        return;
      }
      if (res.state) setState(res.state);
      setPlanMsg(res.plan?.summary || "Applied — re-running the affected stages.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      id="remediation-panel"
      className={`rounded-xl border p-4 space-y-3 ${
        rejected ? "border-danger/40 bg-danger/10" : "border-success/40 bg-success/10"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-sm font-medium ${rejected ? "text-danger" : "text-success"}`}>
          Final Validation: {state.verdict}
        </p>
        <span className="text-[11px] text-muted">
          Discuss the red flags with the validator, then apply the fixes and it re-runs the affected agents.
        </span>
      </div>

      {messages.length > 0 && (
        <div className="rounded-lg border border-border bg-bg p-3 max-h-80 overflow-y-auto space-y-3">
          {messages.map((t, i) => (
            <div key={i} className="text-[12px] leading-relaxed">
              <span
                className={`text-[10px] uppercase tracking-wider mr-2 ${
                  t.role === "operator" ? "text-accent" : "text-warning"
                }`}
              >
                {t.role === "operator" ? "You" : "Validator"}
              </span>
              <span className="whitespace-pre-wrap text-muted-light">{t.text}</span>
            </div>
          ))}
        </div>
      )}

      <textarea
        id="remediation-input"
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
        rows={3}
        disabled={thinking || applying}
        placeholder="Ask the validator about a red flag, or say how you want to fix it (e.g. 'reprice to 36 tokens and move distributions to quarterly')…"
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-white outline-none focus:border-accent transition-colors resize-none disabled:opacity-50"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={send}
          disabled={thinking || applying || !msg.trim()}
          className="rounded-lg border border-border hover:border-border-light text-sm font-medium px-4 py-2 transition-colors disabled:opacity-40"
        >
          {thinking ? "Validator is thinking…" : "Send to validator"}
        </button>
        <button
          onClick={apply}
          disabled={thinking || applying}
          className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-colors disabled:opacity-40"
        >
          {applying ? "Applying…" : "Apply fixes & re-run"}
        </button>
        {planMsg && <span className="text-[11px] text-muted">{planMsg}</span>}
      </div>
    </div>
  );
}

function MasterCard({ running, phase }: { running: boolean; phase?: string }) {
  const master = PIPELINE.find((s) => s.id === "agent-0")!;
  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-panel to-bg p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={`mt-1.5 h-2 w-2 rounded-full ${running ? "bg-success dot-live" : "bg-muted"}`} />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-medium">{master.label}</h3>
              <span className="text-[10px] uppercase tracking-wider text-muted border border-border rounded px-1.5 py-0.5">
                oversight
              </span>
            </div>
            <p className="text-xs text-muted mt-1 max-w-2xl leading-relaxed">{master.summary}</p>
          </div>
        </div>
        <p className="text-[11px] text-muted capitalize">{phase === "complete" ? "Done" : running ? "Monitoring" : "Idle"}</p>
      </div>
    </div>
  );
}

type NewsItem = { title: string; source: string; url: string; date: string; summary: string };
type Knowledge = { label: string; asOf: string; items: NewsItem[]; live: boolean };

function AgentRow({ stage, run }: { stage: Stage; run: StageRun }) {
  const [open, setOpen] = useState(false);
  const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
  const meta = STATUS_META[run.status];
  const live = run.status === "running" || run.status === "looping";

  useEffect(() => {
    if (open && !knowledge) {
      fetch(`/api/knowledge/${stage.id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setKnowledge(d))
        .catch(() => {});
    }
  }, [open, knowledge, stage.id]);

  return (
    <div className="rounded-xl border border-border bg-panel hover:border-border-light transition-colors">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-4 px-4 py-3 text-left">
        <span className={`h-2 w-2 rounded-full ${meta.dot} ${live ? "dot-live" : ""}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{stage.label}</span>
            {stage.humanGate && (
              <span className="text-[10px] text-warning border border-warning/40 rounded px-1.5 py-0.5">approval gate</span>
            )}
            {stage.ponytail && stage.ponytail !== "off" && (
              <span className="text-[10px] text-info border border-info/40 rounded px-1.5 py-0.5">ponytail {stage.ponytail}</span>
            )}
          </div>
          <span className="text-xs text-muted">{stage.role}</span>
        </div>
        {run.loops > 0 && <span className="text-[11px] text-info font-mono">loop ×{run.loops}</span>}
        <span className={`text-xs ${meta.color}`}>{meta.label}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/60">
          <p className="text-xs text-muted-light leading-relaxed mb-3">{stage.summary}</p>
          {stage.team && (
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="text-[11px] text-muted">{stage.team.manager}</span>
              <span className="text-muted">·</span>
              {stage.team.members.map((m) => (
                <span key={m} className="text-[11px] border border-border rounded px-1.5 py-0.5 text-muted-light">{m}</span>
              ))}
            </div>
          )}

          {/* live agent output */}
          {run.output && (
            <div className="rounded-lg border border-border bg-bg p-3 mb-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium text-muted-light">Agent output</span>
                {run.note && <span className="text-[10px] text-muted">{run.note}</span>}
              </div>
              <pre className="text-[11px] text-muted-light leading-relaxed whitespace-pre-wrap font-sans max-h-72 overflow-y-auto">
                {run.output}
              </pre>
            </div>
          )}

          {/* knowledge feed */}
          <div className="rounded-lg border border-border bg-bg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-muted-light">
                {knowledge ? knowledge.label : "Loading latest…"}
              </span>
              {knowledge && (
                <span className="text-[10px] text-muted flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 rounded-full ${knowledge.live ? "bg-success" : "bg-muted"}`} />
                  {knowledge.live ? "live" : "snapshot"} · as of {knowledge.asOf}
                </span>
              )}
            </div>
            <ul className="space-y-2">
              {knowledge?.items.map((it) => (
                <li key={it.url} className="text-[11px]">
                  <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                    {it.title}
                  </a>
                  <span className="text-muted"> — {it.source}, {it.date}</span>
                  <p className="text-muted-light mt-0.5 leading-relaxed">{it.summary}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3 flex gap-4 text-[11px] text-muted">
            <span>expected ~{stage.expectedMin}m</span>
            <span>flag at {stage.flagAtMin}m</span>
          </div>
        </div>
      )}
    </div>
  );
}
