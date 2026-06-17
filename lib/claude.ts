// Claude client + the agent knowledge-refresh powered by web search.
//
// The key lives in .env.local (ANTHROPIC_API_KEY) — never committed, never
// hardcoded. The SDK reads it from the environment automatically.

import Anthropic from "@anthropic-ai/sdk";
import type { NewsItem } from "./knowledge";

// The news/knowledge refresh just distills web-search results — Sonnet 4.6 is
// the optimized choice (cheaper than Opus, and supports web-search dynamic
// filtering that Haiku does not). Override with KNOWLEDGE_MODEL if needed.
export const CLAUDE_MODEL =
  process.env.KNOWLEDGE_MODEL || process.env.CLAUDE_MODEL || "claude-sonnet-4-6";

export function hasClaude(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

function client(): Anthropic {
  return new Anthropic(); // reads ANTHROPIC_API_KEY from env
}

function textOf(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

// Pull the first JSON array out of a model response (tolerates stray prose).
function extractJsonArray(text: string): unknown[] | null {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Live refresh for one agent domain. Returns null on any failure so callers
// fall back to the seeded snapshot.
export async function fetchNewsViaClaude(
  label: string,
  topics: string[]
): Promise<NewsItem[] | null> {
  if (!hasClaude()) return null;
  const c = client();
  const today = new Date().toISOString().slice(0, 10);
  const prompt =
    `You are the knowledge-refresh agent for the "${label}" domain of a real-world-asset ` +
    `tokenization workflow. Today is ${today}. Use web search to find the most important, ` +
    `recent developments on these topics:\n` +
    topics.map((t) => `- ${t}`).join("\n") +
    `\n\nReturn ONLY a JSON array (no prose, no markdown fences) of up to 5 items, each ` +
    `exactly: {"title","source","url","date","summary"}. "date" is ISO YYYY-MM-DD. ` +
    `Prefer items from the last 60 days. Keep each "summary" under 240 characters.`;

  const tools = [{ type: "web_search_20260209" as const, name: "web_search" as const }];
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt }];

  try {
    let resp = await c.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 4000,
      thinking: { type: "adaptive" },
      tools,
      messages,
    });

    // Server-side tool loop may pause after 10 iterations — resume.
    let guard = 0;
    while (resp.stop_reason === "pause_turn" && guard++ < 4) {
      messages.push({ role: "assistant", content: resp.content });
      resp = await c.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 4000,
        thinking: { type: "adaptive" },
        tools,
        messages,
      });
    }

    if (resp.stop_reason === "refusal") return null;

    const items = extractJsonArray(textOf(resp.content));
    if (!items) return null;
    return items
      .filter((it): it is NewsItem => {
        const o = it as Record<string, unknown>;
        return (
          typeof o?.title === "string" &&
          typeof o?.source === "string" &&
          typeof o?.url === "string" &&
          typeof o?.date === "string" &&
          typeof o?.summary === "string"
        );
      })
      .slice(0, 5);
  } catch {
    return null;
  }
}
