// Pull form-input values out of the operator's uploaded documents. The relevant
// pipeline agent — the Property Investment Analyst (Haiku) for the property page,
// the Tokenomics Agent (Opus) for the tokenomics page — reads the already-extracted
// document text (see docs.ts) and returns the fields it can determine. Those
// pre-fill the form; the operator reviews and saves. We never overwrite silently:
// the agent omits anything it can't read, and the panel only patches what comes back.

import Anthropic from "@anthropic-ai/sdk";
import { getDocsContext } from "./docs";
import { MODELS } from "./roles";

export type ExtractTarget = "property" | "tokenomics";

export type ExtractResult = {
  fields: Record<string, unknown>;
  filled: string[];
  agent: string;
  note?: string;
};

type Spec = { agent: string; model: string; persona: string; schema: string };

const SPECS: Record<ExtractTarget, Spec> = {
  property: {
    agent: "Property Investment Analyst",
    model: MODELS["agent-1"],
    persona:
      "You are a Property Investment Analyst for real-world-asset tokenization, reading the operator's " +
      "uploaded source documents (appraisals, leases, rent rolls, deeds, title reports, offering memos) " +
      "to populate the deal's property inputs.",
    schema: `{
  "name": string,            // property name or street address
  "type": "Commercial" | "Residential" | "Mixed-use" | "Industrial" | "Retail",
  "city": string,
  "state": string,           // US state name or province
  "jurisdiction": string,    // country/region, e.g. "US"
  "valuation": number,       // appraised or market value (number only)
  "annualIncome": number,    // gross annual rental income (number only)
  "existingDebt": number,    // outstanding mortgage/loan balance (number only)
  "ownership": "Sole owner" | "Co-owned" | "LLC" | "Trust" | "Existing SPV",
  "titleStatus": "Clear" | "Lien present" | "Under dispute",
  "investorTarget": "Retail" | "Accredited" | "Institutional" | "Mixed tranches",
  "hasSPV": boolean          // is a legal entity / SPV already in place
}`,
  },
  tokenomics: {
    agent: "Tokenomics Agent",
    model: MODELS["agent-3-5"],
    persona:
      "You are the Tokenomics Agent for real-world-asset tokenization, reading the operator's uploaded " +
      "source documents (appraisals, rent rolls, term sheets, offering memos, financial models) to " +
      "populate the deal's tokenomics inputs.",
    schema: `{
  "assetValue": number,            // total asset / property value (number only)
  "annualRent": number,            // gross annual rental income (number only)
  "tokenSupply": number,           // total token supply if stated
  "tokenPrice": number,            // price per token if stated
  "platformFeePct": number,        // platform fee as a percent (e.g. 2 for 2%)
  "mgmtFeePct": number,            // management fee as a percent
  "ownerRetainPct": number,        // percent of equity the owner retains
  "minInvestment": number,         // minimum investment per investor (number only)
  "raiseTarget": number,           // total capital raise target (number only)
  "distributionFrequency": "Monthly" | "Quarterly" | "Semi-annual" | "Annual" | "None / reinvest"
}`,
  },
};

// First JSON object in a model response, tolerating stray prose/fences.
function extractJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function extractInputs(target: ExtractTarget): Promise<ExtractResult> {
  const spec = SPECS[target];
  const base: ExtractResult = { fields: {}, filled: [], agent: spec.agent };

  if (!process.env.ANTHROPIC_API_KEY)
    return { ...base, note: "No API key configured." };

  const docs = getDocsContext(20_000);
  if (!docs)
    return { ...base, note: "No readable documents — upload files on the Documents tab first." };

  const prompt =
    `${spec.persona}\n\n` +
    `From the documents below, extract ONLY the values you can determine with confidence. ` +
    `Return ONLY a JSON object using these exact keys and allowed values. OMIT any key you cannot ` +
    `determine from the documents — do not guess, do not include null. Use plain numbers (no currency ` +
    `symbols, no thousands separators).\n\nSchema:\n${spec.schema}\n\n--- DOCUMENTS ---\n${docs}`;

  try {
    const c = new Anthropic({ maxRetries: 3 }); // reads ANTHROPIC_API_KEY from env
    const resp = await c.messages.create({
      model: process.env.CLAUDE_MODEL || spec.model,
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    });
    const text = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const obj = extractJsonObject(text);
    if (!obj) return { ...base, note: "Could not read structured values from the documents." };
    return { fields: obj, filled: Object.keys(obj), agent: spec.agent };
  } catch {
    return { ...base, note: "Extraction failed — try again." };
  }
}
