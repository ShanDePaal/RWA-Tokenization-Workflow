"use client";

import { useEffect, useState } from "react";
import PipelineView from "./PipelineView";
import TokenomicsPanel from "./TokenomicsPanel";
import PropertyPanel from "./PropertyPanel";
import DocumentsPanel from "./DocumentsPanel";
import AlertsPanel from "./AlertsPanel";
import HackerDashboard from "./HackerDashboard";
import SystemCheck from "./SystemCheck";
import ChatHelp from "./ChatHelp";
import Logo from "./Logo";

type Tab = "pipeline" | "buildroom" | "property" | "documents" | "tokenomics" | "alerts" | "system";

const TABS: { id: Tab; label: string }[] = [
  { id: "pipeline", label: "Pipeline" },
  { id: "buildroom", label: "Build Room" },
  { id: "property", label: "Property" },
  { id: "documents", label: "Documents" },
  { id: "tokenomics", label: "Tokenomics" },
  { id: "alerts", label: "Alerts" },
  { id: "system", label: "System" },
];

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("pipeline");
  // First-run system-check gate. Persisted server-side (not localStorage), since
  // the desktop app's random port would reset localStorage every launch.
  const [checked, setChecked] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setChecked(s ? !!s.systemChecked : true))
      .catch(() => setChecked(true));
  }, []);

  if (checked === null) return <div className="min-h-screen bg-bg" />;
  if (!checked) return <SystemCheck onDone={() => setChecked(true)} />;

  return (
    <div className="min-h-screen flex flex-col">
      {/* top bar */}
      <header className="border-b border-border bg-panel/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo size={26} />
            <span className="text-sm font-medium">TokenForge</span>
            <span className="text-xs text-muted border border-border rounded-md px-2 py-0.5">
              RWA tokenization
            </span>
          </div>
        </div>
      </header>

      {/* tabs */}
      <nav className="border-b border-border bg-bg">
        <div className="mx-auto max-w-7xl px-6 flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`relative px-3 py-3 text-sm transition-colors ${
                tab === t.id ? "text-white" : "text-muted hover:text-muted-light"
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute bottom-0 left-0 right-0 h-px bg-white" />
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-6 py-8">
        {tab === "pipeline" && <PipelineView />}
        {tab === "buildroom" && <HackerDashboard />}
        {tab === "property" && <PropertyPanel />}
        {tab === "documents" && <DocumentsPanel />}
        {tab === "tokenomics" && <TokenomicsPanel />}
        {tab === "alerts" && <AlertsPanel />}
        {tab === "system" && (
          <div className="max-w-lg">
            <h2 className="text-lg font-semibold tracking-tight mb-1">System</h2>
            <p className="text-sm text-muted mb-5">Your hardware and the workload setting.</p>
            <SystemCheck embedded />
          </div>
        )}
      </main>

      <ChatHelp />
    </div>
  );
}
