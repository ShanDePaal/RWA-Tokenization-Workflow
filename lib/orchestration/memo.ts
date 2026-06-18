// Rolling "Deal Memo": a compressed, accumulating handoff state the engine
// maintains between agents. After each stage, the engine distills that agent's
// deliverable into a short note (hard facts preserved verbatim) and appends it
// here; downstream agents read the relevant notes instead of re-ingesting full
// upstream outputs. Persisted to disk for crash/resume safety, mirrored to a
// human-readable Markdown file, and included in the export package.

import { readFileSync, writeFileSync } from "node:fs";
import { dataFile } from "./datadir";

export type MemoEntry = { id: string; label: string; entry: string; at: number };

const JSON_FILE = dataFile("deal-memo.json"); // source of truth for resume
const MD_FILE = dataFile("deal-memo.md"); // human-readable mirror

let ENTRIES: Record<string, MemoEntry> = {};
let ORDER: string[] = [];

// restore persisted memo on load so a resumed run keeps prior handoff state
try {
  const saved = JSON.parse(readFileSync(JSON_FILE, "utf8"));
  ENTRIES = saved.entries || {};
  ORDER = saved.order || Object.keys(ENTRIES);
} catch {
  /* no memo yet */
}

function persist() {
  try {
    writeFileSync(JSON_FILE, JSON.stringify({ entries: ENTRIES, order: ORDER }));
  } catch {
    /* best effort */
  }
  try {
    writeFileSync(MD_FILE, renderMarkdown());
  } catch {
    /* best effort */
  }
}

export function setEntry(id: string, label: string, entry: string): void {
  if (!ENTRIES[id]) ORDER.push(id);
  ENTRIES[id] = { id, label, entry: entry.trim(), at: Date.now() };
  persist();
}

export function getEntry(id: string): string | undefined {
  return ENTRIES[id]?.entry || undefined;
}

export function hasEntries(): boolean {
  return ORDER.length > 0;
}

export function clearAll(): void {
  ENTRIES = {};
  ORDER = [];
  persist();
}

export function clearEntries(ids: string[]): void {
  for (const id of ids) delete ENTRIES[id];
  ORDER = ORDER.filter((id) => ENTRIES[id]);
  persist();
}

// Just the per-stage entries (## headings) — for embedding in the run report.
export function memoEntriesMarkdown(): string {
  return ORDER.map((id) => ENTRIES[id])
    .filter(Boolean)
    .map((e) => `### ${e.label}\n\n${e.entry}`)
    .join("\n\n");
}

// Full standalone document — written to deal-memo.md and shipped in the zip.
export function renderMarkdown(): string {
  let md = `# Deal Memo — distilled running state\n\n`;
  md += `_Compressed key facts each agent hands to the next. Auto-generated and updated as the run progresses; hard figures and decision lines are preserved verbatim._\n`;
  if (!ORDER.length) {
    md += `\n_(empty — start a run from the Pipeline tab)_\n`;
    return md;
  }
  for (const id of ORDER) {
    const e = ENTRIES[id];
    if (e) md += `\n## ${e.label}\n\n${e.entry}\n`;
  }
  return md;
}
