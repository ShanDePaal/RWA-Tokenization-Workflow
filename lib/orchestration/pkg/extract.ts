// Best-effort parsing of an agent's markdown deliverable into real files.
// The agents emit LLM text with fenced code blocks; we pull those out so the
// export package contains deployable .sol files and frontend/backend sources
// rather than one blob of prose.

export type CodeBlock = { lang: string; code: string };

export function parseFencedBlocks(md: string): CodeBlock[] {
  const blocks: CodeBlock[] = [];
  const re = /```([\w.+-]*)[^\n]*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    blocks.push({ lang: (m[1] || "").trim().toLowerCase(), code: m[2].replace(/\s+$/, "") });
  }
  return blocks;
}

// Extract each Solidity contract as its own .sol file, named after the first
// contract/interface/library declaration. Guarantees SPDX + pragma so the file
// compiles standalone.
export function extractSolFiles(md: string): { name: string; code: string }[] {
  const blocks = parseFencedBlocks(md).filter(
    (b) => /sol/.test(b.lang) || /pragma\s+solidity/.test(b.code)
  );
  const files: { name: string; code: string }[] = [];
  const counts = new Map<string, number>();
  let fallback = 1;
  for (const b of blocks) {
    let code = b.code.trim();
    if (!code) continue;
    const decl = code.match(/(?:abstract\s+)?(?:contract|interface|library)\s+([A-Za-z_]\w*)/);
    let base = decl ? decl[1] : `Contract${fallback++}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    const name = seen === 0 ? `${base}.sol` : `${base}_${seen + 1}.sol`;
    if (!/SPDX-License-Identifier/.test(code)) code = `// SPDX-License-Identifier: MIT\n${code}`;
    if (!/pragma\s+solidity/.test(code)) {
      code = code.replace(/(\/\/ SPDX-License-Identifier:[^\n]*\n)/, `$1pragma solidity ^0.8.20;\n`);
    }
    files.push({ name, code });
  }
  return files;
}

const EXT: Record<string, string> = {
  typescript: "ts", ts: "ts", tsx: "tsx", javascript: "js", js: "js", jsx: "jsx",
  json: "json", solidity: "sol", sol: "sol", bash: "sh", sh: "sh", shell: "sh",
  yaml: "yml", yml: "yml", css: "css", html: "html", graphql: "graphql", sql: "sql", env: "env",
};

// Extract frontend/backend source files. Prefers an explicit "// File: path"
// hint on the first line of a block; otherwise falls back to a numbered name by
// language. Prose-only blocks (no language, no hint) are skipped.
export function extractCodeFiles(md: string, base: string): { path: string; content: string }[] {
  const blocks = parseFencedBlocks(md);
  const files: { path: string; content: string }[] = [];
  const used = new Set<string>();
  let n = 1;
  for (const b of blocks) {
    const code = b.code.replace(/^\s*\n/, "");
    if (!code.trim()) continue;
    const firstLine = code.split("\n")[0].trim();
    let path: string | null = null;
    const hint = firstLine.match(/(?:\/\/|#|<!--|\/\*)?\s*(?:File|Path)?\s*:?\s*([\w./-]+\.[A-Za-z]\w*)/);
    if (hint && /[./]/.test(hint[1]) && /\.[A-Za-z]\w*$/.test(hint[1]) && hint[1].length < 80) {
      path = hint[1].replace(/^[./]+/, "");
    }
    if (!path) {
      const ext = EXT[b.lang];
      if (ext) path = `${base}-${n++}.${ext}`;
    }
    if (!path) continue;
    let p = path;
    let k = 1;
    while (used.has(p)) {
      const dot = path.lastIndexOf(".");
      p = `${path.slice(0, dot)}-${k++}${path.slice(dot)}`;
    }
    used.add(p);
    files.push({ path: p, content: code });
  }
  return files;
}
