// Remediation store: the operator's conversation with the Final Validation agent
// (agent-9) about its red flags, plus the per-agent fix directives produced when
// the operator applies the agreed plan. Persisted to disk (same pattern as
// inputs.json / run-state.json) so it survives a restart and is readable by the
// engine when it re-runs the pipeline.

import { readFileSync, writeFileSync } from "node:fs";
import { dataFile } from "./datadir";

const FILE = dataFile("remediation.json");

export type ChatTurn = { role: "operator" | "validator"; text: string; at: number };

export type Remediation = {
  messages: ChatTurn[];
  // stageId -> natural-language directive injected into that agent on re-run
  directives: Record<string, string>;
};

let STATE: Remediation = { messages: [], directives: {} };

try {
  const saved = JSON.parse(readFileSync(FILE, "utf8")) as Partial<Remediation>;
  STATE = { messages: saved.messages || [], directives: saved.directives || {} };
} catch {
  /* none yet */
}

function save() {
  try {
    writeFileSync(FILE, JSON.stringify(STATE));
  } catch {
    /* best effort */
  }
}

export function getRemediation(): Remediation {
  return STATE;
}

export function addOperatorTurn(text: string): void {
  STATE.messages.push({ role: "operator", text, at: Date.now() });
  save();
}

export function addValidatorTurn(text: string): void {
  STATE.messages.push({ role: "validator", text, at: Date.now() });
  save();
}

export function getDirective(stageId: string): string {
  return STATE.directives[stageId] || "";
}

export function setDirectives(map: Record<string, string>): void {
  STATE.directives = { ...map };
  save();
}

// Drop the directives (after a remediation re-run completes) so they never leak
// into an unrelated later resume. The chat transcript is kept until a fresh run.
export function clearDirectives(): void {
  STATE.directives = {};
  save();
}

// Wipe everything — called on a fresh run start/reset.
export function clearAll(): void {
  STATE = { messages: [], directives: {} };
  save();
}
