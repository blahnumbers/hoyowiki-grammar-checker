// Golden snapshots: comparing the reward panel's rows and totals.

export function describeRow(row) {
  const range = (min, max) => (min === max ? `${min}` : `${min}–${max}`);
  return `[${row.module}] ${row.name} ×${row.qty} = ${range(row.min, row.max)} (loc ${range(
    row.locMin,
    row.locMax
  )})${row.included ? "" : " [excluded]"}`;
}

export function diffSnapshots(expected, actual) {
  const lines = [];
  const width = Math.max(expected.rows.length, actual.rows.length);
  for (let index = 0; index < width; index += 1) {
    const before = expected.rows[index];
    const after = actual.rows[index];
    const a = before ? describeRow(before) : "";
    const b = after ? describeRow(after) : "";
    if (a === b) continue;
    if (a) lines.push(`  - ${a}`);
    if (b) lines.push(`  + ${b}`);
  }
  const flagged = JSON.stringify(expected.unrecognized || []);
  const actualFlagged = JSON.stringify(actual.unrecognized || []);
  if (flagged !== actualFlagged) {
    lines.push(`  - unrecognized headings ${flagged}`);
    lines.push(`  + unrecognized headings ${actualFlagged}`);
  }
  const totals = JSON.stringify(expected.totals);
  const actualTotals = JSON.stringify(actual.totals);
  if (totals !== actualTotals) {
    lines.push(`  - totals ${totals}`);
    lines.push(`  + totals ${actualTotals}`);
  }
  return lines;
}

// The browser replays of the corpus check that the panel shows what the
// core computes (tests/golden-node.mjs checks the scoring of every article
// on Node): one article per category, and one per language not covered yet.
export function browserSample(entries) {
  const categories = new Set();
  const langs = new Set();
  const picked = [];
  for (const entry of entries) {
    const category = entry.category || "";
    if (categories.has(category)) continue;
    categories.add(category);
    langs.add(entry.lang);
    picked.push(entry);
  }
  for (const entry of entries) {
    if (langs.has(entry.lang)) continue;
    langs.add(entry.lang);
    picked.push(entry);
  }
  return picked;
}
