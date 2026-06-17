// Runtime settings that tune how hard the workflow pushes the local device.
// Performance mode runs the coding teams sequentially (fewer concurrent live
// streams to render) and downshifts the heaviest model — easier on a modest
// machine. Initialized from PERF_MODE env; toggleable in-app via /api/settings.

export type Settings = { perfMode: boolean };

let SETTINGS: Settings = { perfMode: process.env.PERF_MODE === "1" };

export function getSettings(): Settings {
  return SETTINGS;
}

export function setSettings(patch: Partial<Settings>): Settings {
  SETTINGS = { ...SETTINGS, ...patch };
  return SETTINGS;
}
