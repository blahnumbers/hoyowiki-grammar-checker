// Golden corpus on Node: the same articles and snapshots as
// tests/golden-corpus.mjs, scored by the core directly (no browser).  The
// panel shows what articleView computes; this test runs articleView on the
// fixtures' API pages and compares articleViewSnapshot with the snapshots.
//
//   node tests/golden-node.mjs                compare against snapshots
//   node tests/golden-node.mjs --only 7742-ru-ru
//
// Snapshots are written by the browser run (golden-corpus.mjs --update),
// which also checks the panel shows the same thing.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreArticleView } from "./helpers/core-node.mjs";
import { diffSnapshots } from "./helpers/golden.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const goldenDir = path.join(__dirname, "golden");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const corpus = readJson(path.join(goldenDir, "corpus.json"));
const checklistFile = path.join(goldenDir, "fixtures", "checklist.json");
const checklist = fs.existsSync(checklistFile) ? readJson(checklistFile) : {};

const argv = process.argv.slice(2);
const onlyIndex = argv.indexOf("--only");
const ONLY = onlyIndex >= 0 ? argv[onlyIndex + 1] : "";
const entryKey = (entry) => `${entry.id}-${entry.lang}`;
const entries = corpus.entries.filter((entry) => !ONLY || entryKey(entry) === ONLY);
if (!entries.length) throw new Error(`No corpus entry matches ${ONLY}`);

const started = Date.now();
const failures = [];
for (const entry of entries) {
  const key = entryKey(entry);
  const fixture = readJson(path.join(goldenDir, "fixtures", `${key}.json`));
  const expected = readJson(path.join(goldenDir, "snapshots", `${key}.json`));
  let actual;
  try {
    ({ snapshot: actual } = scoreArticleView({ ...fixture, checklist }));
  } catch (error) {
    failures.push(`${key}: ${error && error.stack ? error.stack : error}`);
    continue;
  }
  const diff = diffSnapshots(expected, actual);
  if (diff.length) failures.push(`${key} (${entry.category || ""}) differs from snapshot:\n${diff.join("\n")}`);
}

if (failures.length) {
  console.error(`\n${failures.length} golden entr${failures.length === 1 ? "y" : "ies"} failed on Node:\n`);
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} else {
  console.log(`golden corpus on Node OK (${entries.length} entries, ${((Date.now() - started) / 1000).toFixed(1)} s)`);
}
