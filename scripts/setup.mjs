// One-time setup for running from source: create .env.local from the template.
// Cross-platform. Run with:  npm run setup
// (The desktop app collects the key on its first-run screen — this is only for
// web/dev mode.)

import { copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const target = join(REPO, ".env.local");

if (existsSync(target)) {
  console.log(".env.local already exists — leaving it untouched.");
  process.exit(0);
}

copyFileSync(join(REPO, ".env.local.example"), target);
console.log(`Created .env.local.

Next: open it and set ANTHROPIC_API_KEY, then \`npm run desktop:dev\`.`);
