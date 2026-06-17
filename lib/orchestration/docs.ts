// Supporting-document store. Users upload files (appraisals, leases, deeds,
// legal opinions, etc.); we extract their text and feed it to the reasoning
// agents as grounding context. Text is persisted to data/docs.json so uploads
// survive a server restart. Raw binaries are not kept — only the extracted text.

import Anthropic from "@anthropic-ai/sdk";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const DATA_DIR = join(REPO, "data");
const INDEX = join(DATA_DIR, "docs.json");

const PER_DOC_CHARS = 30_000; // cap stored text per document

export type DocMeta = {
  id: string;
  name: string;
  mime: string;
  size: number;
  chars: number;
  addedAt: number;
  note?: string;
};
type Doc = DocMeta & { text: string };

let DOCS: Doc[] = load();

function load(): Doc[] {
  try {
    return JSON.parse(readFileSync(INDEX, "utf8"));
  } catch {
    return [];
  }
}
function persist() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(INDEX, JSON.stringify(DOCS));
}

export function listDocs(): DocMeta[] {
  return DOCS.map(({ text, ...m }) => m); // metadata only
}

export function deleteDoc(id: string): void {
  DOCS = DOCS.filter((d) => d.id !== id);
  persist();
}

// Concatenated document text for agent context, within a total char budget.
export function getDocsContext(budget = 14_000): string {
  if (!DOCS.length) return "";
  let out = "";
  for (const d of DOCS) {
    if (out.length >= budget) break;
    const slice = d.text.slice(0, Math.max(0, budget - out.length));
    out += `\n--- ${d.name} ---\n${slice}\n`;
  }
  return out.trim();
}

function isTextLike(name: string, mime: string): boolean {
  return (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    /\.(txt|md|markdown|csv|json|sol|ts|js|yaml|yml)$/i.test(name)
  );
}

async function claudeExtract(mime: string, b64: string): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) return "";
  try {
    const c = new Anthropic({ maxRetries: 4 });
    const block =
      mime === "application/pdf"
        ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: b64 } }
        : { type: "image" as const, source: { type: "base64" as const, media_type: mime as "image/png", data: b64 } };
    const resp = await c.messages.create({
      model: process.env.DOC_MODEL || "claude-sonnet-4-6",
      max_tokens: 6000,
      messages: [
        {
          role: "user",
          content: [
            block,
            {
              type: "text",
              text:
                "Extract all text and content from this document verbatim as plain text. " +
                "Preserve structure for tables/forms. Output only the extracted content.",
            },
          ],
        },
      ],
    });
    return resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
  } catch {
    return "";
  }
}

async function extractText(name: string, mime: string, buf: Buffer): Promise<string> {
  if (isTextLike(name, mime)) return buf.toString("utf8").slice(0, PER_DOC_CHARS);
  if (mime === "application/pdf" || mime.startsWith("image/")) {
    return (await claudeExtract(mime, buf.toString("base64"))).slice(0, PER_DOC_CHARS);
  }
  return ""; // unsupported (e.g. .docx) — caller surfaces a note
}

export async function addDoc(name: string, mime: string, buf: Buffer): Promise<DocMeta> {
  const text = await extractText(name, mime, buf);
  const note = text ? undefined : "Could not extract text — upload a PDF, image, or text file (export .docx to PDF first).";
  const doc: Doc = {
    id: randomUUID(),
    name,
    mime,
    size: buf.length,
    chars: text.length,
    addedAt: Date.now(),
    note,
    text,
  };
  DOCS.push(doc);
  persist();
  const { text: _t, ...meta } = doc;
  return meta;
}
