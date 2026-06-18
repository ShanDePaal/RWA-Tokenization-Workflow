"use client";

import { useCallback, useEffect, useState } from "react";

type Alert = {
  level: "danger" | "warning" | "info" | "success";
  agent: string;
  msg: string;
  at: number;
};

const TONE: Record<string, { dot: string }> = {
  danger: { dot: "bg-danger" },
  warning: { dot: "bg-warning" },
  info: { dot: "bg-accent" },
  success: { dot: "bg-success" },
};

function ago(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

async function post(action: string) {
  await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
}

export default function AlertsPanel({ embedded }: { embedded?: boolean } = {}) {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/run");
    if (res.ok) {
      const s = await res.json();
      setAlerts(s.alerts || []);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="space-y-6">
      {!embedded && (
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Alerts</h2>
          <p className="text-sm text-muted">Live flags from the Master Operations Manager.</p>
        </div>
      )}

      <div className="rounded-xl border border-border bg-panel divide-y divide-border min-h-[120px]">
        {alerts.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted">
            No alerts yet. Start a run from the Pipeline tab.
          </div>
        ) : (
          alerts.map((a, i) => {
            const tone = TONE[a.level];
            return (
              <div key={i} className="flex items-start gap-3 px-4 py-3.5">
                <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${tone.dot}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{a.agent}</span>
                    <span className="text-[11px] text-muted">{ago(a.at)}</span>
                  </div>
                  <p className="text-xs text-muted-light mt-0.5 leading-relaxed">{a.msg}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => post("abort")}
          className="rounded-lg border border-border bg-panel hover:border-danger/50 text-sm px-4 py-2 text-muted-light transition-colors"
        >
          Abort (snapshot)
        </button>
        <button
          onClick={() => post("reset")}
          className="rounded-lg border border-border bg-panel hover:border-border-light text-sm px-4 py-2 text-muted-light transition-colors"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
