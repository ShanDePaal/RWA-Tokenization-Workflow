// Builds the demo handover package: a .zip with one folder per category
// (report, contracts, frontend, backend, legal, deployment) assembled from the
// agents' deliverables. Best-effort and resilient to partial runs.

import JSZip from "jszip";
import { getInputs } from "./inputs";
import { exportReport, getStageOutputs } from "./engine";
import { buildReportPdf } from "./report";
import * as memo from "./memo";
import { extractSolFiles, extractCodeFiles } from "./pkg/extract";
import { textToPdf } from "./pkg/pdf";
import { hardhatScaffold } from "./pkg/scaffold";

export async function buildExportPackage(): Promise<{ filename: string; base64: string }> {
  const zip = new JSZip();
  const inputs = getInputs();
  const stages = getStageOutputs();
  const out = (id: string) => stages.find((s) => s.id === id)?.output?.trim() || "";
  const present: string[] = [];

  // report/ — the synthesized narrative report as PDF, plus the raw agent
  // outputs as a Markdown appendix so nothing is lost.
  try {
    const { base64 } = await buildReportPdf();
    zip.file("report/tokenization-report.pdf", base64, { base64: true });
    present.push("report/tokenization-report.pdf");
  } catch {
    /* PDF synthesis failed — the Markdown below still carries the full run */
  }
  zip.file("report/full-agent-outputs.md", exportReport().markdown);

  // deal memo — the distilled handoff state, human-readable
  if (memo.hasEntries()) {
    zip.file("report/deal-memo.md", memo.renderMarkdown());
    present.push("report/deal-memo.md");
  }

  // contracts/ — Hardhat scaffold + extracted .sol files
  const scText = out("team-sc");
  const sols = extractSolFiles(scText);
  const tokenName = inputs.property.name || "RWA Token";
  const mainContract = sols[0]?.name.replace(/\.sol$/, "") || "Token";
  for (const [p, content] of Object.entries(hardhatScaffold(tokenName, mainContract))) {
    zip.file(`contracts/${p}`, content);
  }
  if (sols.length) {
    for (const f of sols) zip.file(`contracts/contracts/${f.name}`, f.code);
    present.push(`contracts/ — ${sols.length} Solidity file(s) + Hardhat project`);
  } else if (scText) {
    zip.file("contracts/contracts/EXTRACTED-NOTES.md", scText);
    present.push("contracts/ — Hardhat project (no Solidity block detected; raw notes included)");
  }

  // frontend/ + backend/
  const codeAreas: ReadonlyArray<readonly [string, string]> = [
    ["team-fe", "frontend"],
    ["team-be", "backend"],
  ];
  for (const [id, folder] of codeAreas) {
    const text = out(id);
    if (!text) continue;
    const files = extractCodeFiles(text, folder);
    if (files.length) {
      for (const f of files) zip.file(`${folder}/${f.path}`, f.content);
      present.push(`${folder}/ — ${files.length} file(s)`);
    } else {
      zip.file(`${folder}/${folder}-code.md`, text);
      present.push(`${folder}/ — code.md`);
    }
  }

  // legal/ — PDFs
  const legalDocs: ReadonlyArray<readonly [string, string, string]> = [
    ["agent-2", "01-legal-compliance-roadmap", "Legal Compliance Roadmap"],
    ["agent-3", "02-spv-and-offering-documents", "SPV & Offering Documents"],
  ];
  for (const [id, file, title] of legalDocs) {
    const text = out(id);
    if (!text) continue;
    try {
      zip.file(`legal/${file}.pdf`, await textToPdf(title, text));
      present.push(`legal/${file}.pdf`);
    } catch {
      // never let one un-renderable doc sink the whole package — fall back to md
      zip.file(`legal/${file}.md`, `# ${title}\n\n${text}\n`);
      present.push(`legal/${file}.md (PDF render failed — included as Markdown)`);
    }
  }

  // deployment/
  const dep = out("agent-8");
  if (dep) {
    zip.file("deployment/deployment-plan.md", `# Deployment Plan\n\n${dep}\n`);
    present.push("deployment/deployment-plan.md");
  }
  const val = out("agent-9");
  if (val) {
    zip.file("deployment/mock-transaction-and-validation.md", `# Final Validation & Mock Transaction\n\n${val}\n`);
    present.push("deployment/mock-transaction-and-validation.md");
  }

  zip.file("README.md", readme(inputs.property, present));

  const base64 = await zip.generateAsync({ type: "base64" });
  return { filename: `tokenforge-package-${new Date().toISOString().slice(0, 10)}.zip`, base64 };
}

function readme(p: { name: string; jurisdiction: string; currency: string }, present: string[]): string {
  const when = new Date().toISOString().slice(0, 16).replace("T", " ");
  return `# TokenForge — RWA Tokenization Handover Package

_Generated ${when} UTC_

**Property:** ${p.name || "—"}
**Jurisdiction:** ${p.jurisdiction} (${p.currency})

## Folders
- \`report/\` — full run report (deal inputs + every agent's output)
- \`contracts/\` — ready-to-deploy Hardhat project around the generated Solidity
- \`frontend/\` — generated investor frontend code
- \`backend/\` — generated backend / API code
- \`legal/\` — SPV & compliance document drafts (PDF)
- \`deployment/\` — deployment plan + mock-transaction walkthrough

## Included from this run
${present.length ? present.map((s) => `- ${s}`).join("\n") : "- (run not complete — only available outputs were included)"}

> All artifacts are AI-generated drafts for demonstration. Independently review and
> audit the contracts, and have the legal documents reviewed by qualified counsel,
> before any real-world use.
`;
}
