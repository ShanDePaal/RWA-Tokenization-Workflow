// Render an agent's text deliverable (markdown-ish) into a simple, readable PDF.
// Uses pdf-lib StandardFonts so there are no external font files to bundle — safe
// inside the packaged Electron standalone server. Drafts/outlines only: plain
// typographic flow with bold headings, not a full markdown renderer.

import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 50;
const MAX_W = PAGE_W - MARGIN * 2;

function clean(line: string): string {
  // strip inline markdown markers that we can't style inline
  return line.replace(/\*\*/g, "").replace(/`/g, "").replace(/^\s*[-*]\s+/, "- ");
}

// pdf-lib's StandardFonts use WinAnsi encoding and throw on any character they
// can't represent — check marks, arrows, emoji, etc., which the agents emit
// freely. Map the common ones to ASCII and drop anything still outside the safe
// range, so one stray glyph can't 500 the whole export package.
function pdfSafe(s: string): string {
  return s
    .replace(/[‘’‚′‵]/g, "'")          // ' ' ‚ ′ ‵
    .replace(/[“”„″]/g, '"')                // " " „ ″
    .replace(/[‐-―−]/g, "-")                     // ‐ ‑ ‒ – — ― −
    .replace(/…/g, "...")                                   // …
    .replace(/[•‧●◦⁃]/g, "-")           // • ‧ ● ◦ ⁃
    .replace(/[→⇒➡➔]/g, "->")               // → ⇒ ➡ ➔
    .replace(/[←⇐]/g, "<-")                            // ← ⇐
    .replace(/[✓✔✅]/g, "[x]")                    // ✓ ✔ ✅
    .replace(/[✗✘❌✖]/g, "[ ]")             // ✗ ✘ ❌ ✖
    .replace(/[     ]/g, " ")          // nbsp + thin spaces
    .replace(/[​-‍﻿]/g, "")                       // zero-width chars
    // strip anything still outside tab/newlines + WinAnsi-safe Latin-1 range
    .replace(/[^\t\n\r\x20-\x7E\xA0-\xFF]/g, "");
}

function wrap(text: string, font: PDFFont, size: number): string[] {
  const out: string[] = [];
  for (const word of text.split(/\s+/)) {
    if (!out.length) { out.push(word); continue; }
    const last = out[out.length - 1];
    if (font.widthOfTextAtSize(`${last} ${word}`, size) <= MAX_W) {
      out[out.length - 1] = `${last} ${word}`;
    } else if (font.widthOfTextAtSize(word, size) > MAX_W) {
      // hard-break an over-long token (e.g. a long address/URL)
      let chunk = "";
      for (const ch of word) {
        if (font.widthOfTextAtSize(chunk + ch, size) > MAX_W) { out.push(chunk); chunk = ch; }
        else chunk += ch;
      }
      out.push(chunk);
    } else {
      out.push(word);
    }
  }
  return out.length ? out : [""];
}

export async function textToPdf(title: string, body: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const draw = (text: string, size: number, useBold: boolean) => {
    const f = useBold ? bold : font;
    for (const ln of wrap(pdfSafe(text), f, size)) {
      const lh = size * 1.45;
      if (y - lh < MARGIN) {
        page = doc.addPage([PAGE_W, PAGE_H]);
        y = PAGE_H - MARGIN;
      }
      page.drawText(ln, { x: MARGIN, y: y - size, size, font: f, color: rgb(0.1, 0.1, 0.12) });
      y -= lh;
    }
  };

  draw(title, 18, true);
  y -= 8;

  for (const raw of body.split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) { y -= 7; continue; }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      y -= 4;
      draw(clean(h[2]), h[1].length === 1 ? 15 : h[1].length === 2 ? 13 : 11.5, true);
    } else {
      draw(clean(line), 10, false);
    }
  }

  return doc.save();
}
