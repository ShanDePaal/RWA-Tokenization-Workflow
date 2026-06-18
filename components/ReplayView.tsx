"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PIPELINE } from "@/lib/agents";

type Stage = { id: string; label: string; output: string };
type Snapshot = { savedAt: number; property: { name: string; jurisdiction: string; currency: string }; stages: Stage[] };

// The reasoning agents shown as a compact status strip; the rest as live screens
// — mirrors the Build Room layout. Coding teams animate concurrently to match the
// real parallel DAG.
const UPSTREAM = ["agent-1", "agent-1-5", "agent-2", "agent-3", "agent-3-5"];
const SCREENS = ["team-sc", "team-fe", "team-be", "team-test", "agent-7-5", "agent-8", "agent-9"];
const PHASES: string[][] = [
  ["agent-1"],
  ["agent-1-5"],
  ["agent-2", "agent-3"],
  ["agent-3-5"],
  ["team-sc", "team-fe", "team-be"],
  ["team-test"],
  ["agent-7-5"],
  ["agent-8"],
  ["agent-9"],
];

const label = (id: string) => PIPELINE.find((s) => s.id === id)?.label ?? id;
const DOT: Record<string, string> = {
  pending: "bg-[#333]",
  running: "bg-[#00ff7b]",
  complete: "bg-[#0cce6b]",
};

export default function ReplayView() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [missing, setMissing] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, number>>({});
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [speed, setSpeed] = useState(2);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    fetch("/api/replay")
      .then((r) => r.json())
      .then((d) => (d.ok && d.snapshot ? setSnap(d.snapshot) : setMissing(true)))
      .catch(() => setMissing(true));
  }, []);

  // present phases (only stages that exist in this snapshot)
  const out: Record<string, string> = {};
  for (const s of snap?.stages || []) out[s.id] = s.output;
  const phases = PHASES.map((p) => p.filter((id) => out[id] != null)).filter((p) => p.length);
  const phaseOf: Record<string, number> = {};
  phases.forEach((p, i) => p.forEach((id) => (phaseOf[id] = i)));

  const statusOf = (id: string): "pending" | "running" | "complete" => {
    const len = (out[id] || "").length;
    const r = revealed[id] || 0;
    if (len > 0 && r >= len) return "complete";
    if (phaseOf[id] < phaseIdx) return "complete";
    if (phaseOf[id] === phaseIdx) return "running";
    return "pending";
  };

  const start = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    setRevealed({});
    setPhaseIdx(0);
    setDone(false);
    let pi = 0;
    timer.current = setInterval(() => {
      setRevealed((prev) => {
        const cur = phases[pi];
        if (!cur) return prev;
        const next = { ...prev };
        const step = 14 * speedRef.current;
        let phaseDone = true;
        for (const id of cur) {
          const len = (out[id] || "").length;
          const r = next[id] || 0;
          if (r < len) {
            next[id] = Math.min(len, r + step);
            if (next[id] < len) phaseDone = false;
          }
        }
        if (phaseDone) {
          pi += 1;
          setPhaseIdx(pi);
          if (pi >= phases.length) {
            if (timer.current) clearInterval(timer.current);
            setDone(true);
          }
        }
        return next;
      });
    }, 30);
  }, [phases, out]);

  // auto-start once the snapshot loads
  const startedRef = useRef(false);
  useEffect(() => {
    if (snap && !startedRef.current) {
      startedRef.current = true;
      start();
    }
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [snap, start]);

  const instant = () => {
    if (timer.current) clearInterval(timer.current);
    const all: Record<string, number> = {};
    for (const s of snap?.stages || []) all[s.id] = s.output.length;
    setRevealed(all);
    setPhaseIdx(phases.length);
    setDone(true);
  };

  if (missing) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-center px-6">
        <div className="term text-[#00ff7b]/80">
          <div className="text-lg mb-2">No saved run to replay</div>
          <div className="text-sm text-[#00ff7b]/50">Complete a pipeline run, then click Replay to save and play it back here.</div>
        </div>
      </div>
    );
  }
  if (!snap) return <div className="min-h-screen bg-black" />;

  const completedCount = SCREENS.concat(UPSTREAM).filter((id) => out[id] != null && statusOf(id) === "complete").length;
  const totalCount = SCREENS.concat(UPSTREAM).filter((id) => out[id] != null).length;

  return (
    <div className="min-h-screen bg-black p-4 space-y-4">
      {/* header */}
      <div className="rounded-lg border border-[#1c2a1c] bg-black term px-4 py-3 flex flex-wrap items-center gap-4 scanlines">
        <span className="text-[#00ff7b] text-sm font-semibold tracking-wider">rwa://replay</span>
        <span className="text-[10px] border border-[#f5a623]/60 text-[#f5a623] rounded px-1.5 py-0.5">REPLAY</span>
        <span className="text-[#3a3a3a]">|</span>
        <span className="text-xs text-[#00ff7b]/70 truncate max-w-[28ch]">
          {snap.property.name || "Untitled deal"} <span className="text-[#00ff7b]/40">· {snap.property.jurisdiction} ({snap.property.currency})</span>
        </span>
        <span className="text-xs text-[#00ff7b]/70">
          stages <span className="text-[#00ff7b]">{completedCount}/{totalCount}</span>
        </span>
        <span className="text-xs text-[#00ff7b]/50">saved {new Date(snap.savedAt).toLocaleString()}</span>
        <div className="ml-auto flex items-center gap-2">
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`text-xs rounded px-2 py-1 border transition-colors ${
                speed === s ? "border-[#00ff7b] text-[#00ff7b]" : "border-[#1c2a1c] text-[#00ff7b]/50 hover:text-[#00ff7b]"
              }`}
            >
              {s}×
            </button>
          ))}
          <button onClick={instant} className="text-xs rounded px-2 py-1 border border-[#1c2a1c] text-[#00ff7b]/60 hover:text-[#00ff7b] transition-colors">skip</button>
          <button onClick={start} className="text-xs rounded px-3 py-1 border border-[#0cce6b]/50 text-[#0cce6b] hover:bg-[#0cce6b]/10 transition-colors">
            {done ? "▶ replay" : "↻ restart"}
          </button>
        </div>
      </div>

      {/* upstream reasoning agents */}
      <div className="flex flex-wrap gap-2">
        {UPSTREAM.filter((id) => out[id] != null).map((id) => {
          const st = statusOf(id);
          return (
            <span key={id} className="term text-[11px] flex items-center gap-1.5 border border-[#1c2a1c] bg-black rounded px-2 py-1 text-[#00ff7b]/80">
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[st]} ${st === "running" ? "dot-live" : ""}`} />
              {label(id)}
            </span>
          );
        })}
      </div>

      {/* screens */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {SCREENS.filter((id) => out[id] != null).map((id) => (
          <Screen key={id} id={id} text={(out[id] || "").slice(0, revealed[id] || 0)} status={statusOf(id)} />
        ))}
      </div>
    </div>
  );
}

function Screen({ id, text, status }: { id: string; text: string; status: "pending" | "running" | "complete" }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);
  const active = status === "running";
  return (
    <div className="rounded-lg border border-[#1c2a1c] bg-black overflow-hidden flex flex-col h-64">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[#1c2a1c] bg-[#060a06]">
        <span className={`h-2 w-2 rounded-full ${DOT[status]} ${active ? "dot-live" : ""}`} />
        <span className="term text-[11px] text-[#00ff7b] truncate">{label(id)}</span>
        <span className="term text-[10px] ml-auto text-[#00ff7b]/50">{status}</span>
      </div>
      <div ref={bodyRef} className="term text-[10.5px] leading-relaxed text-[#33ff99] p-2.5 overflow-y-auto flex-1 whitespace-pre-wrap scanlines">
        {text ? (
          <>
            {text}
            {active && <span className="caret" />}
          </>
        ) : (
          <span className="text-[#1f4a2f]">{status === "pending" ? "// idle — awaiting upstream" : active ? "▌" : "// no output"}{active && <span className="caret" />}</span>
        )}
      </div>
    </div>
  );
}
