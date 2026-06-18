"use client";

import { useEffect, useState } from "react";
import { currencyFor, formatMoney } from "@/lib/currency";

type Inputs = {
  assetValue: number;
  tokenSupply: number;
  tokenPrice: number;
  annualRent: number;
  platformFeePct: number;
  platformFeeUnknown: boolean;
  mgmtFeePct: number;
  ownerRetainPct: number;
};

const DEFAULTS: Inputs = {
  assetValue: 5_000_000,
  tokenSupply: 1_000_000,
  tokenPrice: 5,
  annualRent: 350_000,
  platformFeePct: 2,
  platformFeeUnknown: false,
  mgmtFeePct: 8,
  ownerRetainPct: 20,
};

function Field({
  label,
  value,
  onChange,
  suffix,
  step = 1,
  disabled,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  suffix?: string;
  step?: number;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-light">{label}</label>
      <div
        className={`flex items-center rounded-lg border border-border bg-bg focus-within:border-accent transition-colors ${
          disabled ? "opacity-50" : ""
        }`}
      >
        <input
          type="number"
          step={step}
          value={disabled ? "" : value}
          disabled={disabled}
          placeholder={disabled ? placeholder : undefined}
          onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
          className="w-full bg-transparent px-3 py-2 text-sm outline-none disabled:cursor-not-allowed"
        />
        {suffix && <span className="px-3 text-xs text-muted">{suffix}</span>}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "good" | "warn" | "bad";
}) {
  const color =
    tone === "good"
      ? "text-success"
      : tone === "warn"
      ? "text-warning"
      : tone === "bad"
      ? "text-danger"
      : "text-white";
  return (
    <div className="rounded-lg border border-border bg-bg px-4 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`text-lg font-semibold mt-0.5 tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

export default function TokenomicsPanel() {
  const [v, setV] = useState<Inputs>(DEFAULTS);
  const [jurisdiction, setJurisdiction] = useState("US");
  const set = (k: keyof Inputs) => (n: number) => setV((p) => ({ ...p, [k]: n }));
  const cur = currencyFor(jurisdiction);
  const money = (n: number) => formatMoney(n, jurisdiction);

  // Pull the deal's currency from the Property panel so Tokenomics speaks the
  // same currency. Also restores any saved tokenomics inputs.
  useEffect(() => {
    fetch("/api/inputs")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s?.property?.jurisdiction) setJurisdiction(s.property.jurisdiction);
        if (s?.tokenomics) setV((p) => ({ ...p, ...s.tokenomics }));
      })
      .catch(() => {});
  }, []);

  // Debounced autosave so the orchestration engine uses the latest numbers.
  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/inputs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenomics: v }),
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [v]);

  // When the platform fee is unknown, the agent will recommend it — so anything
  // that depends on it is "pending" rather than computed from a guess.
  const feeUnknown = v.platformFeeUnknown;

  // --- derived math (the checks the Tokenomics Agent runs) ---
  const impliedValuation = v.tokenSupply * v.tokenPrice;
  const valuationGap = impliedValuation - v.assetValue;
  const valuationMatch = Math.abs(valuationGap) / v.assetValue < 0.02;

  const grossYieldPct = (v.annualRent / v.assetValue) * 100;
  const feeDrag = (v.platformFeePct + v.mgmtFeePct) / 100;
  const netRent = v.annualRent * (1 - feeDrag);
  const netYieldPct = (netRent / impliedValuation) * 100;
  const yieldPerToken = netRent / v.tokenSupply;

  const investorFloatPct = 100 - v.ownerRetainPct;
  const feeTotalPct = v.platformFeePct + v.mgmtFeePct;

  // red flags
  const flags: string[] = [];
  if (!valuationMatch)
    flags.push("Token supply × price does not match asset value (>2% gap).");
  if (!feeUnknown && feeTotalPct > 30) flags.push("Fees exceed 30% of gross yield.");
  if (v.ownerRetainPct > 80)
    flags.push("Owner retains >80% — investors can't get meaningful exposure.");
  if (!feeUnknown && netYieldPct < 4)
    flags.push("Net yield below 4% — uncompetitive vs T-bills/REITs.");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Tokenomics</h2>
        <p className="text-sm text-muted">
          Live model — mirrors the math the Tokenomics Agent confirms before code handoff.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* inputs */}
        <div className="rounded-xl border border-border bg-panel p-5 space-y-4">
          <h3 className="text-sm font-medium">Inputs</h3>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Asset value" value={v.assetValue} onChange={set("assetValue")} suffix={cur.code} step={1000} />
            <Field label="Annual rent" value={v.annualRent} onChange={set("annualRent")} suffix={cur.code} step={1000} />
            <Field label="Token supply" value={v.tokenSupply} onChange={set("tokenSupply")} step={1000} />
            <Field label="Token price" value={v.tokenPrice} onChange={set("tokenPrice")} suffix={cur.code} step={0.1} />
            <Field
              label="Platform fee"
              value={v.platformFeePct}
              onChange={set("platformFeePct")}
              suffix="%"
              step={0.1}
              disabled={feeUnknown}
              placeholder="agent will recommend"
            />
            <Field label="Mgmt fee" value={v.mgmtFeePct} onChange={set("mgmtFeePct")} suffix="%" step={0.1} />
            <Field label="Owner retains" value={v.ownerRetainPct} onChange={set("ownerRetainPct")} suffix="%" />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-light">
            <input
              type="checkbox"
              checked={feeUnknown}
              onChange={(e) => setV((p) => ({ ...p, platformFeeUnknown: e.target.checked }))}
              className="accent-accent"
            />
            Platform fee unknown — let the Tokenomics Agent recommend it
          </label>
        </div>

        {/* outputs */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat
              label="Implied valuation"
              value={money(impliedValuation)}
              tone={valuationMatch ? "good" : "bad"}
            />
            <Stat label="Gross yield" value={`${grossYieldPct.toFixed(2)}%`} />
            <Stat
              label="Net yield"
              value={feeUnknown ? "pending" : `${netYieldPct.toFixed(2)}%`}
              tone={feeUnknown ? "neutral" : netYieldPct < 4 ? "bad" : netYieldPct < 6 ? "warn" : "good"}
            />
            <Stat
              label="Yield / token"
              value={feeUnknown ? "pending" : `${cur.symbol}${yieldPerToken.toFixed(3)}`}
            />
            <Stat
              label="Investor float"
              value={`${investorFloatPct}%`}
              tone={investorFloatPct < 20 ? "bad" : "neutral"}
            />
            <Stat
              label="Total fees"
              value={feeUnknown ? "pending" : `${feeTotalPct.toFixed(1)}%`}
              tone={feeUnknown ? "neutral" : feeTotalPct > 30 ? "bad" : feeTotalPct > 20 ? "warn" : "good"}
            />
          </div>

          {/* red flag panel */}
          <div className="rounded-xl border border-border bg-panel p-4">
            <h3 className="text-sm font-medium mb-2">Red-flag check</h3>
            {feeUnknown && (
              <p className="text-xs text-accent flex items-center gap-2 mb-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Platform fee pending — the Tokenomics Agent will recommend one from the
                property details and live market data, then finalize net yield and fees.
              </p>
            )}
            {flags.length === 0 ? (
              <p className="text-xs text-success flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Model is sound — would pass the Tokenomics Agent.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {flags.map((f) => (
                  <li key={f} className="text-xs text-danger flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-danger shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
