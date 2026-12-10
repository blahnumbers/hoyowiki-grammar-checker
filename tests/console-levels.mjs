import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..", "extension");

const files = [
  "background.js",
  "content/content.js",
  "content/scoring/core.js",
  "content/reward.js",
  "sidepanel/sidepanel.js",
  "options/options.js",
  "popup/popup.js",
  "shared/page-lang.js"
];

for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  assert.ok(
    !/console\.(warn|error)\s*\(/.test(source),
    `${file}: console.warn/console.error is listed on chrome://extensions; use console.debug`
  );
}

console.log("console levels OK");
