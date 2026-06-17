// One-time setup: create .env.local from the template with a random session
// secret. Cross-platform. Run with:  npm run setup
//
// After this, open .env.local and paste your ANTHROPIC_API_KEY and a dashboard
// password, then `npm run build` and `npm run control`.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const example = join(REPO, ".env.local.example");
const target = join(REPO, ".env.local");

if (existsSync(target)) {
  console.log(".env.local already exists — leaving it untouched.");
  process.exit(0);
}

let content = readFileSync(example, "utf8");
content = content.replace(
  /^SESSION_SECRET=.*$/m,
  `SESSION_SECRET=${randomBytes(32).toString("hex")}`
);
writeFileSync(target, content);

console.log(`Created .env.local with a fresh SESSION_SECRET.

Next steps:
  1. Open .env.local and set:
       ANTHROPIC_API_KEY   (from https://console.anthropic.com)
       DASHBOARD_USER / DASHBOARD_PASSWORD  (your login)
  2. npm run build
  3. npm run control        → opens http://localhost:4000, click Start

For a permanent public URL, set TUNNEL_PROVIDER in .env.local (see the file).`);
