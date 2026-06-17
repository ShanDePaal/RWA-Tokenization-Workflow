"use client";

import { useState } from "react";

type Property = {
  name: string;
  type: string;
  location: string;
  jurisdiction: string;
  valuation: number;
  annualIncome: number;
  ownership: string;
  existingDebt: number;
  titleStatus: string;
  hasSPV: boolean;
  investorTarget: string;
  notes: string;
};

const DEFAULTS: Property = {
  name: "",
  type: "Commercial",
  location: "",
  jurisdiction: "US — Delaware",
  valuation: 0,
  annualIncome: 0,
  ownership: "Sole owner",
  existingDebt: 0,
  titleStatus: "Clear",
  hasSPV: false,
  investorTarget: "Accredited",
  notes: "",
};

const SELECTS: Partial<Record<keyof Property, string[]>> = {
  type: ["Commercial", "Residential", "Mixed-use", "Industrial", "Retail"],
  jurisdiction: ["US — Delaware", "US — Wyoming", "Cayman", "UAE — ADGM", "Singapore", "EU"],
  ownership: ["Sole owner", "Co-owned", "LLC", "Trust", "Existing SPV"],
  titleStatus: ["Clear", "Lien present", "Under dispute"],
  investorTarget: ["Retail", "Accredited", "Institutional", "Mixed tranches"],
};

function Text({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-light">{label}</label>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
      />
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  suffix?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-light">{label}</label>
      <div className="flex items-center rounded-lg border border-border bg-bg focus-within:border-accent transition-colors">
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
          className="w-full bg-transparent px-3 py-2 text-sm outline-none"
        />
        {suffix && <span className="px-3 text-xs text-muted">{suffix}</span>}
      </div>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (s: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-light">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
      >
        {options.map((o) => (
          <option key={o} value={o} className="bg-bg">
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function PropertyPanel() {
  const [p, setP] = useState<Property>(DEFAULTS);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof Property>(k: K) => (val: Property[K]) => {
    setP((prev) => ({ ...prev, [k]: val }));
    setSaved(false);
  };

  const capRate = p.valuation > 0 ? (p.annualIncome / p.valuation) * 100 : 0;
  const ltv = p.valuation > 0 ? (p.existingDebt / p.valuation) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Property details</h2>
          <p className="text-sm text-muted">
            Inputs the Property Analyst and Tokenization Specialist work from.
          </p>
        </div>
        <button
          onClick={async () => {
            await fetch("/api/inputs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ property: p }),
            });
            setSaved(true);
          }}
          className="rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 transition-colors"
        >
          {saved ? "Saved ✓" : "Save inputs"}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border bg-panel p-5 grid grid-cols-2 gap-4">
          <Text label="Property name" value={p.name} onChange={set("name")} placeholder="Greenhouse Business Park" />
          <Select label="Type" value={p.type} options={SELECTS.type!} onChange={set("type")} />
          <Text label="Location" value={p.location} onChange={set("location")} placeholder="City, State" />
          <Select label="Jurisdiction" value={p.jurisdiction} options={SELECTS.jurisdiction!} onChange={set("jurisdiction")} />
          <Num label="Valuation" value={p.valuation} onChange={set("valuation")} suffix="USD" />
          <Num label="Annual income" value={p.annualIncome} onChange={set("annualIncome")} suffix="USD" />
          <Num label="Existing debt" value={p.existingDebt} onChange={set("existingDebt")} suffix="USD" />
          <Select label="Ownership" value={p.ownership} options={SELECTS.ownership!} onChange={set("ownership")} />
          <Select label="Title status" value={p.titleStatus} options={SELECTS.titleStatus!} onChange={set("titleStatus")} />
          <Select label="Investor target" value={p.investorTarget} options={SELECTS.investorTarget!} onChange={set("investorTarget")} />
          <label className="col-span-2 flex items-center gap-2 text-sm text-muted-light">
            <input
              type="checkbox"
              checked={p.hasSPV}
              onChange={(e) => set("hasSPV")(e.target.checked)}
              className="accent-accent"
            />
            SPV / legal entity already in place
          </label>
          <div className="col-span-2 space-y-1.5">
            <label className="text-xs font-medium text-muted-light">Notes</label>
            <textarea
              value={p.notes}
              onChange={(e) => set("notes")(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors resize-none"
              placeholder="Anything the analyst should know…"
            />
          </div>
        </div>

        {/* derived snapshot */}
        <div className="rounded-xl border border-border bg-panel p-5 space-y-4 h-fit">
          <h3 className="text-sm font-medium">Snapshot</h3>
          <div className="space-y-3">
            <div>
              <p className="text-[11px] text-muted">Cap rate</p>
              <p className={`text-lg font-semibold tabular-nums ${capRate < 4 ? "text-warning" : "text-success"}`}>
                {capRate.toFixed(2)}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Loan-to-value</p>
              <p className={`text-lg font-semibold tabular-nums ${ltv > 70 ? "text-danger" : "text-white"}`}>
                {ltv.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Equity value</p>
              <p className="text-lg font-semibold tabular-nums text-white">
                ${Math.max(0, p.valuation - p.existingDebt).toLocaleString()}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-muted leading-relaxed border-t border-border pt-3">
            These feed Agent 1's recommendation and the Tokenization Specialist's strategy options.
          </p>
        </div>
      </div>
    </div>
  );
}
