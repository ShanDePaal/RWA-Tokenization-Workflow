"use client";

import { useEffect, useState } from "react";
import PipelineView from "./PipelineView";
import TokenomicsPanel from "./TokenomicsPanel";
import PropertyPanel from "./PropertyPanel";
import DocumentsPanel from "./DocumentsPanel";
import HackerDashboard from "./HackerDashboard";
import SystemCheck from "./SystemCheck";
import AlertsToaster from "./AlertsToaster";
import ChatHelp from "./ChatHelp";
import Logo from "./Logo";

type Tab = "pipeline" | "property" | "documents" | "tokenomics";

const TABS: { id: Tab; label: string }[] = [
  { id: "pipeline", label: "Pipeline" },
  { id: "property", label: "Property" },
  { id: "documents", label: "Documents" },
  { id: "tokenomics", label: "Tokenomics" },
];

// Open the Build Room in its own window. In the desktop app this is a real
// Electron window (via the preload bridge); in a browser it's a popup.
function openBuildRoom() {
  const bridge = (window as unknown as { rwa?: { openBuildRoom?: () => void } }).rwa;
  if (bridge?.openBuildRoom) bridge.openBuildRoom();
  else window.open("/buildroom", "_blank", "width=1280,height=860");
}

// Snapshot the current run (if complete) then open the Replay window — animates
// a saved run with no API calls. Great for demos.
async function openReplay() {
  try { await fetch("/api/replay", { method: "POST" }); } catch { /* ignore */ }
  const bridge = (window as unknown as { rwa?: { openReplay?: () => void } }).rwa;
  if (bridge?.openReplay) bridge.openReplay();
  else window.open("/replay", "_blank", "width=1280,height=860");
}

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("pipeline");
  const [systemOpen, setSystemOpen] = useState(false);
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
            {/* left icon cluster: System (gear) + Build Room (terminal) */}
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-border">
              <button
                onClick={() => setSystemOpen(true)}
                title="System"
                aria-label="System"
                className="h-8 w-8 rounded-md text-muted hover:text-white hover:bg-bg flex items-center justify-center transition-colors"
              >
                <GearIcon />
              </button>
              <button
                onClick={openBuildRoom}
                title="Build Room (opens in a new window)"
                aria-label="Build Room"
                className="h-8 w-8 rounded-md text-muted hover:text-[#00ff7b] hover:bg-bg flex items-center justify-center transition-colors"
              >
                <TerminalIcon />
              </button>
              <button
                onClick={openReplay}
                title="Replay last run (opens in a new window)"
                aria-label="Replay"
                className="h-8 w-8 rounded-md text-muted hover:text-[#f5a623] hover:bg-bg flex items-center justify-center transition-colors"
              >
                <PlayIcon />
              </button>
            </div>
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
        {tab === "property" && <PropertyPanel />}
        {tab === "documents" && <DocumentsPanel />}
        {tab === "tokenomics" && <TokenomicsPanel />}
      </main>

      {/* System modal */}
      {systemOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={() => setSystemOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-bg p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">System</h2>
                <p className="text-sm text-muted">Your hardware and the workload setting.</p>
              </div>
              <button
                onClick={() => setSystemOpen(false)}
                className="text-muted hover:text-white text-sm"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <SystemCheck embedded />
          </div>
        </div>
      )}

      <AlertsToaster />
      <ChatHelp />
    </div>
  );
}

function GearIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function TerminalIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" y1="19" x2="20" y2="19" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
    </svg>
  );
}
