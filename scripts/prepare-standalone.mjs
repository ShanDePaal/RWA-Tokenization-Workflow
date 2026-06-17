// After `next build` with output:"standalone", the standalone folder is missing
// the client static assets and public/. Copy them in so the bundled server can
// serve a complete app. Run as part of the desktop build.

import { cpSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const standalone = join(REPO, ".next", "standalone");

if (!existsSync(standalone)) {
  console.error("No .next/standalone — run `next build` (with output:'standalone') first.");
  process.exit(1);
}

// .next/static -> .next/standalone/.next/static
const staticSrc = join(REPO, ".next", "static");
const staticDst = join(standalone, ".next", "static");
mkdirSync(dirname(staticDst), { recursive: true });
cpSync(staticSrc, staticDst, { recursive: true });

// public -> .next/standalone/public
const publicSrc = join(REPO, "public");
if (existsSync(publicSrc)) {
  cpSync(publicSrc, join(standalone, "public"), { recursive: true });
}

console.log("Standalone bundle assembled (static + public copied in).");
