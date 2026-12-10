// Golden corpus on Node: the same articles and snapshots as
// tests/golden-corpus.mjs, scored by the core directly (no browser).  The
// panel shows what articleView computes; this test runs articleView on the
// fixtures' API pages and compares articleViewSnapshot with the snapshots.
// Each article is also audited as a first fill (auditView): the published
// revision is the page with no modules, the pending revision is the real
// page.  It must pay what the article view pays, in every category.
//
//   node tests/golden-node.mjs                compare against snapshots
//   node tests/golden-node.mjs --only 7742-ru-ru
//   node tests/golden-node.mjs --update       rewrite snapshots from the core
//
// The browser run (golden-corpus.mjs) checks the panel shows the same
// thing, on a sample.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreArticleView, scoreAuditFirstFill } from "./helpers/core-node.mjs";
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
const UPDATE = argv.includes("--update");
const entryKey = (entry) => `${entry.id}-${entry.lang}`;
const entries = corpus.entries.filter((entry) => !ONLY || entryKey(entry) === ONLY);
if (!entries.length) throw new Error(`No corpus entry matches ${ONLY}`);

const started = Date.now();
const failures = [];
for (const entry of entries) {
  // jsdom holds Ranges by WeakRef, and a WeakRef keeps its target until the
  // current job ends: yield after each article, or every article's markup
  // stays in memory.
  await new Promise((resolve) => setImmediate(resolve));
  const key = entryKey(entry);
  const fixture = readJson(path.join(goldenDir, "fixtures", `${key}.json`));
  const snapshotFile = path.join(goldenDir, "snapshots", `${key}.json`);
  const expected = fs.existsSync(snapshotFile) ? readJson(snapshotFile) : null;
  let actual;
  try {
    ({ snapshot: actual } = scoreArticleView({ ...fixture, checklist }));
  } catch (error) {
    failures.push(`${key}: ${error && error.stack ? error.stack : error}`);
    continue;
  }
  if (UPDATE) {
    const snapshot = { entry: key, ...actual };
    if (JSON.stringify(snapshot) !== JSON.stringify(expected)) {
      fs.writeFileSync(snapshotFile, `${JSON.stringify(snapshot, null, 1)}\n`, "utf8");
      console.log(`updated ${key} (${actual.rows.length} rows)`);
    }
    continue;
  }
  if (!expected) {
    failures.push(`${key}: no snapshot; run with --update and review the result`);
    continue;
  }
  const diff = diffSnapshots(expected, actual);
  if (diff.length) failures.push(`${key} (${entry.category || ""}) differs from snapshot:\n${diff.join("\n")}`);

  // The audit suggests one number per module: the lower end of a sheet
  // range, so the lower ends are compared.
  let audit;
  try {
    audit = scoreAuditFirstFill({ ...fixture, checklist });
  } catch (error) {
    failures.push(`${key} audit: ${error && error.stack ? error.stack : error}`);
    continue;
  }
  const article = { orig: expected.totals.orig.min, loc: expected.totals.loc.min };
  if (JSON.stringify(audit.totals) !== JSON.stringify(article)) {
    failures.push(
      `${key} (${entry.category || ""}): audit ${JSON.stringify(audit.totals)} != article ${JSON.stringify(article)}\n` +
        audit.view.rows.map((row) => `    ${row.name}: ${row.score} / ${row.localization}`).join("\n")
    );
  }
}

if (failures.length) {
  console.error(`\n${failures.length} golden entr${failures.length === 1 ? "y" : "ies"} failed on Node:\n`);
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} else {
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    UPDATE
      ? `golden snapshots updated on Node (${entries.length} entries, ${seconds} s)`
      : `golden corpus on Node OK (${entries.length} entries, audit = article view, ${seconds} s)`
  );
}
