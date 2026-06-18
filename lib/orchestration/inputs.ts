// Server-side store for the property + tokenomics inputs the dashboard collects.
// Executors read these to ground each agent's work in the real deal. Persisted to
// disk so a resumed run uses the same deal parameters after a restart.

import { readFileSync, writeFileSync } from "node:fs";
import { dataFile } from "./datadir";

const FILE = dataFile("inputs.json");

export type WorkflowInputs = {
  property: {
    name: string;
    type: string;
    city: string;
    state: string;
    currency: string;
    jurisdiction: string;
    valuation: number;
    annualIncome: number;
    existingDebt: number;
    ownership: string;
    titleStatus: string;
    investorTarget: string;
    notes: string;
  };
  tokenomics: {
    assetValue: number;
    tokenSupply: number;
    tokenPrice: number;
    annualRent: number;
    platformFeePct: number;
    platformFeeUnknown: boolean;
    mgmtFeePct: number;
    ownerRetainPct: number;
  };
};

let INPUTS: WorkflowInputs = {
  property: {
    name: "",
    type: "Commercial",
    city: "",
    state: "",
    currency: "USD",
    jurisdiction: "US",
    valuation: 5_000_000,
    annualIncome: 350_000,
    existingDebt: 0,
    ownership: "Sole owner",
    titleStatus: "Clear",
    investorTarget: "Accredited",
    notes: "",
  },
  tokenomics: {
    assetValue: 5_000_000,
    tokenSupply: 1_000_000,
    tokenPrice: 5,
    annualRent: 350_000,
    platformFeePct: 2,
    platformFeeUnknown: false,
    mgmtFeePct: 8,
    ownerRetainPct: 20,
  },
};

// restore persisted inputs over the defaults on load
try {
  const saved = JSON.parse(readFileSync(FILE, "utf8"));
  INPUTS = {
    property: { ...INPUTS.property, ...(saved.property || {}) },
    tokenomics: { ...INPUTS.tokenomics, ...(saved.tokenomics || {}) },
  };
} catch {
  /* no saved inputs yet */
}

export function getInputs(): WorkflowInputs {
  return INPUTS;
}

export function setInputs(patch: Partial<WorkflowInputs>): WorkflowInputs {
  INPUTS = {
    property: { ...INPUTS.property, ...(patch.property || {}) },
    tokenomics: { ...INPUTS.tokenomics, ...(patch.tokenomics || {}) },
  };
  try {
    writeFileSync(FILE, JSON.stringify(INPUTS));
  } catch {
    /* best effort */
  }
  return INPUTS;
}
