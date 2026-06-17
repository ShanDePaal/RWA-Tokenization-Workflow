"use client";

// Sample alert feed from the Master Operations Manager. Wire this to the real
// orchestration backend to stream live alerts.
const ALERTS = [
  {
    level: "danger",
    agent: "Smart Contract Team",
    msg: "Debugging a reentrancy finding for 2h 14m — now on audit loop #8. You may want to intervene.",
    time: "just now",
  },
  {
    level: "warning",
    agent: "Frontend Team",
    msg: "Blocked 25m waiting on Smart Contract Team ABI.",
    time: "6m ago",
  },
  {
    level: "warning",
    agent: "Legal Compliance Agent",
    msg: "SPV operating agreement in revision longer than expected (52m / 60m threshold).",
    time: "12m ago",
  },
  {
    level: "info",
    agent: "API Health Watcher",
    msg: "Sepolia RPC latency elevated (1.8s avg). Still within tolerance.",
    time: "20m ago",
  },
  {
    level: "success",
    agent: "Tokenomics Agent",
    msg: "Model confirmed on revision #2 — handed off to coding teams.",
    time: "34m ago",
  },
];

const TONE: Record<string, { dot: string; text: string }> = {
  danger: { dot: "bg-danger", text: "text-danger" },
  warning: { dot: "bg-warning", text: "text-warning" },
  info: { dot: "bg-accent", text: "text-accent" },
  success: { dot: "bg-success", text: "text-success" },
};

export default function AlertsPanel() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Alerts</h2>
        <p className="text-sm text-muted">
          Proactive flags from the Master Operations Manager.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-panel divide-y divide-border">
        {ALERTS.map((a, i) => {
          const tone = TONE[a.level];
          return (
            <div key={i} className="flex items-start gap-3 px-4 py-3.5">
              <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${tone.dot}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{a.agent}</span>
                  <span className="text-[11px] text-muted">{a.time}</span>
                </div>
                <p className="text-xs text-muted-light mt-0.5 leading-relaxed">{a.msg}</p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button className="text-[11px] border border-border rounded px-2 py-1 text-muted hover:text-white hover:border-border-light transition-colors">
                  Let it run
                </button>
                <button className="text-[11px] border border-border rounded px-2 py-1 text-muted hover:text-white hover:border-border-light transition-colors">
                  Intervene
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        {["Pause pipeline", "Restart agent", "Override gate", "Abort (snapshot)"].map(
          (label) => (
            <button
              key={label}
              className="rounded-lg border border-border bg-panel hover:border-border-light text-sm px-4 py-2 text-muted-light transition-colors"
            >
              {label}
            </button>
          )
        )}
      </div>
    </div>
  );
}
