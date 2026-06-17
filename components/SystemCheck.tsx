"use client";

import { useEffect, useState } from "react";
import Logo from "./Logo";

type Sys = {
  cpuModel: string;
  cores: number;
  ramGB: number;
  platform: string;
  arch: string;
  tier: "strong" | "ok" | "light";
  recommendedPerfMode: boolean;
};

const TIER = {
  strong: { label: "Strong", color: "text-success", dot: "bg-success",
    blurb: "Your machine can run the full workflow unfettered — all coding teams in parallel on the top model mix." },
  ok: { label: "Good", color: "text-success", dot: "bg-success",
    blurb: "Your machine handles the workflow well. Parallel coding teams should render smoothly." },
  light: { label: "Modest", color: "text-warning", dot: "bg-warning",
    blurb: "Your machine is on the lighter side. Performance mode is recommended for a smoother experience." },
};

// `embedded` = shown as the System tab (no full-screen / Enter button).
export default function SystemCheck({ onDone, embedded }: { onDone?: () => void; embedded?: boolean }) {
  const [sys, setSys] = useState<Sys | null>(null);
  const [perf, setPerf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const s = await fetch("/api/system").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (s) { setSys(s); setPerf(s.recommendedPerfMode); }
      const cur = await fetch("/api/settings").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (cur && typeof cur.perfMode === "boolean") setPerf(cur.perfMode);
      const rwa = (window as unknown as { rwa?: { getVersion?: () => Promise<string> } }).rwa;
      if (rwa?.getVersion) setVersion(await rwa.getVersion().catch(() => null));
    })();
  }, []);

  async function post(body: object) {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => {});
  }

  async function savePerf(v: boolean) {
    setPerf(v);
    await post({ perfMode: v });
  }

  async function enter() {
    setSaving(true);
    await post({ perfMode: perf, systemChecked: true });
    onDone?.();
  }

  const t = sys ? TIER[sys.tier] : null;

  const card = (
    <div className="w-full max-w-lg">
      {!embedded && (
        <div className="mb-7 text-center">
          <div className="inline-flex mb-4">
            <Logo size={44} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">System check</h1>
          <p className="text-sm text-muted mt-1">Let&apos;s make sure your device is set up for a smooth run.</p>
        </div>
      )}

      <div className="rounded-xl border border-border bg-panel p-6 space-y-5">
        {/* verdict */}
        <div className="flex items-center gap-3">
          <span className={`h-2.5 w-2.5 rounded-full ${t?.dot || "bg-muted"}`} />
          <span className={`text-sm font-medium ${t?.color || "text-muted"}`}>
            {sys ? `${t?.label} — your hardware` : "Checking your hardware…"}
          </span>
        </div>
        {t && <p className="text-xs text-muted-light leading-relaxed">{t.blurb}</p>}

        {/* specs */}
        {sys && (
          <div className="grid grid-cols-2 gap-3">
            <Spec label="CPU" value={sys.cpuModel} sub={`${sys.cores} cores`} />
            <Spec label="Memory" value={`${sys.ramGB} GB RAM`} sub={`${sys.platform}/${sys.arch}`} />
          </div>
        )}

        {/* perf toggle */}
        <label className="flex items-start gap-3 rounded-lg border border-border bg-bg p-3 cursor-pointer">
          <input type="checkbox" checked={perf} onChange={(e) => savePerf(e.target.checked)} className="mt-0.5 accent-accent" />
          <span>
            <span className="text-sm font-medium block">Performance mode (easier on this device)</span>
            <span className="text-xs text-muted leading-relaxed">
              Runs the coding teams one at a time instead of all at once, and uses a lighter model.
              Slower overall, but lighter on your machine and cheaper.
            </span>
          </span>
        </label>

        <p className="text-[11px] text-muted leading-relaxed">
          Note: the heavy AI work runs on Anthropic&apos;s servers — your device mainly drives the
          interface and the live build screens. You can change this anytime from the System tab.
        </p>

        {!embedded && (
          <button
            onClick={enter}
            disabled={saving || !sys}
            className="w-full rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-medium py-2.5 transition-colors"
          >
            {saving ? "Entering…" : "Enter dashboard"}
          </button>
        )}

        {embedded && version && (
          <div className="flex items-center justify-between border-t border-border pt-4">
            <span className="text-xs text-muted">TokenForge v{version}</span>
            <button
              onClick={() => (window as unknown as { rwa?: { checkForUpdates?: () => void } }).rwa?.checkForUpdates?.()}
              className="text-xs border border-border rounded px-3 py-1.5 text-muted-light hover:border-border-light transition-colors"
            >
              Check for updates
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) return card;
  return <main className="grid-bg min-h-screen flex items-center justify-center px-4">{card}</main>;
}

function Spec({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-border bg-bg px-3 py-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="text-sm font-medium mt-0.5 truncate" title={value}>{value}</p>
      <p className="text-[11px] text-muted mt-0.5">{sub}</p>
    </div>
  );
}
