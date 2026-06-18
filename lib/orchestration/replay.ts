// Replay snapshots: freeze a completed run to disk so it can be re-played in the
// Replay window with zero API calls — instant, free, deterministic. Used for
// demos (run once at home, replay the polished run live).

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dataFile } from "./datadir";
import { getState, getStageOutputs } from "./engine";
import { getInputs } from "./inputs";

const FILE = dataFile("replay.json");

export type ReplaySnapshot = {
  savedAt: number;
  property: { name: string; jurisdiction: string; currency: string };
  stages: { id: string; label: string; output: string }[];
};

// Snapshot the current run if it's complete. If it isn't, leave any existing
// snapshot untouched so the saved demo run is never clobbered by a half-run.
export function saveReplay(): { ok: boolean; saved: boolean } {
  if (getState().phase !== "complete") return { ok: existsSync(FILE), saved: false };
  const p = getInputs().property;
  const snap: ReplaySnapshot = {
    savedAt: Date.now(),
    property: { name: p.name, jurisdiction: p.jurisdiction, currency: p.currency },
    stages: getStageOutputs().filter((s) => s.output),
  };
  try {
    writeFileSync(FILE, JSON.stringify(snap));
    return { ok: true, saved: true };
  } catch {
    return { ok: false, saved: false };
  }
}

export function getReplay(): { ok: boolean; snapshot?: ReplaySnapshot } {
  try {
    return { ok: true, snapshot: JSON.parse(readFileSync(FILE, "utf8")) };
  } catch {
    return { ok: false };
  }
}
