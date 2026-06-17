"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import PipelineView from "./PipelineView";
import TokenomicsPanel from "./TokenomicsPanel";
import PropertyPanel from "./PropertyPanel";
import DocumentsPanel from "./DocumentsPanel";
import AlertsPanel from "./AlertsPanel";
import HackerDashboard from "./HackerDashboard";
import SystemCheck from "./SystemCheck";
import ChatHelp from "./ChatHelp";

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
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("pipeline");
  // First-run system-check gate (shown once, before the dashboard).
  const [checked, setChecked] = useState(true);
  useEffect(() => {
    setChecked(localStorage.getItem("rwa_system_checked") === "1");
    // Re-apply the saved performance setting to the server (survives restarts).
    if (localStorage.getItem("rwa_perf") === "1") {
      fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfMode: true }),
      }).catch(() => {});
    }
  }, []);

  if (!checked) {
    return (
      <SystemCheck
        onDone={() => {
          localStorage.setItem("rwa_system_checked", "1");
          setChecked(true);
        }}
      />
    );
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* top bar */}
      <header className="border-b border-border bg-panel/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-bg">
              <span className="text-accent text-sm font-semibold">R</span>
            </div>
            <span className="text-sm font-medium">RWA Tokenization Workflow</span>
            <span className="text-xs text-muted border border-border rounded-md px-2 py-0.5">
              control dashboard
            </span>
          </div>
          <button
            onClick={logout}
            className="text-xs text-muted hover:text-white transition-colors"
          >
            Sign out
          </button>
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
