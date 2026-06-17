// Runtime settings, persisted to disk so they survive restarts. Performance mode
// runs the coding teams sequentially and downshifts the heaviest model — easier
// on a modest machine. systemChecked records that the first-run system check was
// acknowledged (persisted server-side because the desktop app uses a random port,
// which would reset browser localStorage every launch).

import { readFileSync, writeFileSync } from "node:fs";
import { dataFile } from "./datadir";

const FILE = dataFile("settings.json");

export type Settings = { perfMode: boolean; systemChecked: boolean };

let SETTINGS: Settings = {
  perfMode: process.env.PERF_MODE === "1",
  systemChecked: false,
};

try {
  SETTINGS = { ...SETTINGS, ...JSON.parse(readFileSync(FILE, "utf8")) };
} catch {
  /* no saved settings yet */
}

export function getSettings(): Settings {
  return SETTINGS;
}

export function setSettings(patch: Partial<Settings>): Settings {
  SETTINGS = { ...SETTINGS, ...patch };
  try {
    writeFileSync(FILE, JSON.stringify(SETTINGS));
  } catch {
    /* best effort */
  }
  return SETTINGS;
}
