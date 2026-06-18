"use client";

import { useState } from "react";
import { JURISDICTIONS, US_STATES, currencyFor, formatMoney, isUS } from "@/lib/currency";

type Property = {
  name: string;
  type: string;
  city: string;
  state: string;
  currency: string;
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
  city: "",
  state: "",
  currency: "USD",
  jurisdiction: "US",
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
  jurisdiction: JURISDICTIONS,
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

  // Currency follows the jurisdiction; switching out of the US clears the state
  // (which was a US-only dropdown selection).
  const setJurisdiction = (j: string) => {
    setP((prev) => ({
      ...prev,
      jurisdiction: j,
      currency: currencyFor(j).code,
      state: isUS(j) ? prev.state : "",
    }));
    setSaved(false);
  };

  const cur = currencyFor(p.jurisdiction);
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
          <Text label="Property name" value={p.name} onChange={set("name")} />
          <Select label="Type" value={p.type} options={SELECTS.type!} onChange={set("type")} />
          <Text label="City" value={p.city} onChange={set("city")} placeholder="City" />
          {isUS(p.jurisdiction) ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-light">State</label>
              <select
                value={p.state}
                onChange={(e) => set("state")(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
              >
                <option value="" className="bg-bg">—</option>
                {US_STATES.map((s) => (
                  <option key={s} value={s} className="bg-bg">{s}</option>
                ))}
              </select>
            </div>
          ) : (
            <Text label="State / Province" value={p.state} onChange={set("state")} placeholder="Optional" />
          )}
          <Select label="Jurisdiction" value={p.jurisdiction} options={SELECTS.jurisdiction!} onChange={setJurisdiction} />
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-light">Currency</label>
            <div className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted-light flex items-center justify-between">
              <span>{cur.code}</span>
              <span className="text-muted">{cur.symbol}</span>
            </div>
          </div>
          <Num label="Valuation" value={p.valuation} onChange={set("valuation")} suffix={cur.code} />
          <Num label="Annual income" value={p.annualIncome} onChange={set("annualIncome")} suffix={cur.code} />
          <Num label="Existing debt" value={p.existingDebt} onChange={set("existingDebt")} suffix={cur.code} />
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
                {formatMoney(Math.max(0, p.valuation - p.existingDebt), p.jurisdiction)}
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
