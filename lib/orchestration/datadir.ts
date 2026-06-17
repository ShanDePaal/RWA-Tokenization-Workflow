// Single writable location for everything that must survive a restart (run
// checkpoints, deal inputs, uploaded documents). The desktop app sets DATA_DIR
// to a stable per-user folder (Electron userData) so it persists across app
// updates; in web/dev mode it falls back to ./data in the repo.

import { join } from "node:path";
import { mkdirSync } from "node:fs";

export const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), "data");

export function dataFile(name: string): string {
  mkdirSync(DATA_DIR, { recursive: true });
  return join(DATA_DIR, name);
}
