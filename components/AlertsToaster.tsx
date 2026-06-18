"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AlertsPanel from "./AlertsPanel";

type Alert = { level: "danger" | "warning" | "info" | "success"; agent: string; msg: string; at: number };

const BORDER: Record<string, string> = {
  danger: "border-danger/60",
  warning: "border-warning/60",
  info: "border-accent/60",
  success: "border-success/60",
};
const DOT: Record<string, string> = {
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-accent",
  success: "bg-success",
};

// Global alerts surface: nothing is shown until an alert is actually made.
// A new alert slides in as a toast (auto-dismisses); once any alert exists a
// small bell lets you expand the full history. Mounted once in the Dashboard.
export default function AlertsToaster() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [toast, setToast] = useState<Alert | null>(null);
  const [open, setOpen] = useState(false);
  // Highest alert timestamp we've already surfaced — persists for the session so
  // re-opening history doesn't re-fire old toasts.
  const seenRef = useRef(0);
  const initedRef = useRef(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/run");
    if (!res.ok) return;
    const s = await res.json();
    const list: Alert[] = s.alerts || [];
    setAlerts(list);
    const newest = list.reduce((m, a) => Math.max(m, a.at), 0);
    // First load establishes the baseline — pre-existing alerts don't pop.
    if (!initedRef.current) {
      initedRef.current = true;
      seenRef.current = newest;
      return;
    }
    if (newest > seenRef.current) {
      seenRef.current = newest;
      const latest = [...list].sort((a, b) => b.at - a.at)[0];
      if (latest) setToast(latest);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  // auto-dismiss the toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      {/* toast — only rendered when a fresh alert arrives */}
      {toast && (
        <div className="fixed top-16 right-6 z-50 w-80 animate-in">
          <div className={`rounded-xl border ${BORDER[toast.level]} bg-panel shadow-xl p-4`}>
            <div className="flex items-start gap-3">
              <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${DOT[toast.level]}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{toast.agent}</span>
                  <button
                    onClick={() => setToast(null)}
                    className="text-muted hover:text-white text-xs leading-none"
                    aria-label="Dismiss"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-xs text-muted-light mt-0.5 leading-relaxed">{toast.msg}</p>
                <button
                  onClick={() => { setOpen(true); setToast(null); }}
                  className="text-[11px] text-accent hover:underline mt-2"
                >
                  View all alerts
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* persistent bell — appears once any alert exists, opens history */}
      {alerts.length > 0 && (
        <button
          onClick={() => setOpen((o) => !o)}
          className="fixed bottom-6 left-6 z-40 h-11 w-11 rounded-full border border-border bg-panel hover:border-border-light shadow-lg flex items-center justify-center transition-colors"
          title="Alerts"
          aria-label="Alerts"
        >
          <span className="text-lg">🔔</span>
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[10px] font-medium flex items-center justify-center">
            {alerts.length}
          </span>
        </button>
      )}

      {/* expandable history panel */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl border border-border bg-bg p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Alerts</h2>
                <p className="text-sm text-muted">Live flags from the Master Operations Manager.</p>
              </div>
              <button onClick={() => setOpen(false)} className="text-muted hover:text-white text-sm" aria-label="Close">
                ✕
              </button>
            </div>
            <AlertsPanel embedded />
          </div>
        </div>
      )}
    </>
  );
}
