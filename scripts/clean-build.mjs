// Remove build outputs before a desktop build so artifacts never accumulate
// inside the Next standalone bundle (which would balloon the installer).

import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
for (const dir of [".next", "dist-electron"]) {
  rmSync(join(REPO, dir), { recursive: true, force: true });
}
console.log("Cleaned .next and dist-electron.");
