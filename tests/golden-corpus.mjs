// Golden corpus: real HoYoWiki articles replayed offline, compared against a
// full snapshot of the reward panel (every row, every value, all totals).
//
//   node tests/golden-corpus.mjs            compare against snapshots (offline)
//   node tests/golden-corpus.mjs --update   rewrite snapshots from current output
//   node tests/golden-corpus.mjs --capture  re-download fixtures from the live wiki
//   node tests/golden-corpus.mjs --only 7193-en-us   run one entry
//
// Fixtures (tests/golden/fixtures) hold the rendered article body and the API
// responses.  Snapshots (tests/golden/snapshots) are what the extension shows
// today.  A snapshot is not proof of correctness: tests/golden/corpus.json
// records which rows were reviewed against the rules and which are known to be
// wrong, so fixing a rule shows up as an intentional snapshot diff.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  launchExtension,
  clickPanelAction,
  waitForStablePanel,
  repoRoot
} from "./helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const goldenDir = path.join(__dirname, "golden");
const fixturesDir = path.join(goldenDir, "fixtures");
const snapshotsDir = path.join(goldenDir, "snapshots");
const corpus = JSON.parse(fs.readFileSync(path.join(goldenDir, "corpus.json"), "utf8"));
const manifest = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "extension", "manifest.json"), "utf8")
);

const argv = process.argv.slice(2);
const CAPTURE = argv.includes("--capture");
const UPDATE = argv.includes("--update") || CAPTURE;
const onlyIndex = argv.indexOf("--only");
const ONLY = onlyIndex >= 0 ? argv[onlyIndex + 1] : "";

const entryKey = (entry) => `${entry.id}-${entry.lang}`;
const fixturePath = (entry) => path.join(fixturesDir, `${entryKey(entry)}.json`);
const snapshotPath = (entry) => path.join(snapshotsDir, `${entryKey(entry)}.json`);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`, "utf8");
};

const entries = corpus.entries.filter((entry) => !ONLY || entryKey(entry) === ONLY);
if (!entries.length) throw new Error(`No corpus entry matches ${ONLY}`);

// ------------------------------------------------------------ offline replay
const fixtures = new Map();
const apiFixtures = new Map();
if (!CAPTURE) {
  for (const entry of entries) {
    if (!fs.existsSync(fixturePath(entry))) {
      throw new Error(`No fixture for ${entryKey(entry)}; run with --capture first.`);
    }
    const fixture = readJson(fixturePath(entry));
    fixtures.set(entryKey(entry), fixture);
    // The same entry may appear in several languages, so API payloads are
    // indexed by entry id and language.
    for (const [lang, payload] of Object.entries(fixture.apis || {})) {
      apiFixtures.set(`${fixture.id}|${lang}`, payload);
    }
  }
}

// One browser per parallel worker: the article language is a browser-wide
// cookie, so two articles cannot share a browser at the same time.
async function launchReplay(index) {
  const { context, worker } = await launchExtension({ name: `golden-${index}` });
  if (CAPTURE) return context;
  const cors = {
    "access-control-allow-origin": "https://wiki.hoyolab.com",
    "access-control-allow-credentials": "true"
  };
  // Registered first so the more specific routes below take precedence.
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (/^(chrome-extension|data|blob):/.test(url)) return route.continue();
    return route.abort();
  });
  await context.route("https://sg-act-public-api.hoyolab.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          ...cors,
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS"
        }
      });
      return;
    }
    const url = new URL(request.url());
    const id = url.searchParams.get("entry_page_id");
    const lang = url.searchParams.get("lang") || "en-us";
    const payload = apiFixtures.get(`${id}|${lang}`);
    await route.fulfill({
      status: payload ? 200 : 404,
      headers: cors,
      contentType: "application/json",
      body: JSON.stringify(payload || { retcode: -1, message: "no fixture", data: null })
    });
  });
  await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", async (route) => {
    const url = new URL(route.request().url());
    const id = (url.pathname.match(/\/entry\/(\d+)/) || [])[1];
    const lang = url.searchParams.get("lang") || "en-us";
    const fixture = fixtures.get(`${id}-${lang}`);
    if (!fixture) {
      await route.fulfill({ status: 404, body: "missing fixture" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html lang="${fixture.lang}"><head><meta charset="utf-8"><title>${
        fixture.title || "Golden"
      }</title></head><body>${fixture.html}</body></html>`
    });
  });
  await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
    })
  );

  const checklist = path.join(fixturesDir, "checklist.json");
  if (fs.existsSync(checklist)) {
    await worker.evaluate((data) => chrome.storage.local.set(data), readJson(checklist));
  }
  return context;
}

// ------------------------------------------------------------------ capture
async function fetchPageJson(page, id, lang) {
  return page.evaluate(
    async ({ id, lang }) => {
      const response = await fetch(
        `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2?entry_page_id=${id}&lang=${lang}`,
        { credentials: "include", headers: { "x-rpc-language": lang, "x-rpc-wiki_app": "genshin" } }
      );
      return response.ok ? response.json() : null;
    },
    { id, lang }
  );
}

async function captureFixture(page, entry) {
  const saved = await page.evaluate(() => {
    const clone = document.body.cloneNode(true);
    for (const node of clone.querySelectorAll("#hwgc-root, script, noscript, link")) {
      node.remove();
    }
    return { title: document.title || "", html: clone.innerHTML || "" };
  });
  const apis = {};
  for (const lang of new Set([entry.lang, "en-us"])) {
    const payload = await fetchPageJson(page, entry.id, lang);
    if (payload) apis[lang] = payload;
  }
  writeJson(fixturePath(entry), {
    id: entry.id,
    lang: entry.lang,
    capturedAt: new Date().toISOString(),
    extensionVersion: manifest.version,
    title: saved.title,
    html: saved.html,
    apis
  });
}

// ------------------------------------------------------------------ compare
function describeRow(row) {
  const range = (min, max) => (min === max ? `${min}` : `${min}–${max}`);
  return `[${row.module}] ${row.name} ×${row.qty} = ${range(row.min, row.max)} (loc ${range(
    row.locMin,
    row.locMax
  )})${row.included ? "" : " [excluded]"}`;
}

function diffSnapshots(expected, actual) {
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

const failures = [];
async function runEntry(context, entry) {
  await context.addCookies([
    { name: "mi18nLang", value: entry.lang, domain: ".hoyolab.com", path: "/" }
  ]);
  const page = await context.newPage();
  // HWGC_DEBUG=1: print the page's console (debugging the extension).
  if (process.env.HWGC_DEBUG) page.on("console", (message) => console.log(`  [page] ${message.text()}`));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entry.id}?lang=${entry.lang}`, {
    waitUntil: "domcontentloaded",
    timeout: 90000
  });
  await page.waitForFunction(() => document.querySelector("#hwgc-root")?.shadowRoot, null, {
    timeout: 60000
  });
  if (CAPTURE) await page.waitForTimeout(7000); // live page: let the site render
  await clickPanelAction(page, "open-floating", "open");
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']"),
    null,
    { timeout: 20000 }
  );
  await clickPanelAction(page, "view-reward");
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-rule[data-rw-min]"),
    null,
    { timeout: 30000 }
  );
  const panel = await waitForStablePanel(page);
  if (CAPTURE) await captureFixture(page, entry);
  await page.close();

  const actual = { entry: entryKey(entry), ...panel };
  if (errors.length) failures.push(`${entryKey(entry)}: page errors: ${errors.join("; ")}`);

  if (UPDATE) {
    writeJson(snapshotPath(entry), actual);
    console.log(`updated ${entryKey(entry)} (${actual.rows.length} rows)`);
    return;
  }
  if (!fs.existsSync(snapshotPath(entry))) {
    failures.push(`${entryKey(entry)}: no snapshot; run with --update and review the result`);
    return;
  }
  const expected = readJson(snapshotPath(entry));
  const diff = diffSnapshots(expected, actual);
  if (diff.length) {
    failures.push(`${entryKey(entry)} (${entry.category || ""}) differs from snapshot:\n${diff.join("\n")}`);
  } else {
    console.log(`ok ${entryKey(entry)} (${actual.rows.length} rows)`);
  }
}

// HWGC_GOLDEN_JOBS sets the number of browsers (default 3; capture: 1).
const jobs = CAPTURE ? 1 : Math.max(1, Number(process.env.HWGC_GOLDEN_JOBS) || 3);
const queue = [...entries];
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async (_, index) => {
    const context = await launchReplay(index);
    try {
      while (queue.length) await runEntry(context, queue.shift());
    } finally {
      await context.close();
    }
  })
);
failures.sort();

if (failures.length) {
  console.error(`\n${failures.length} golden entr${failures.length === 1 ? "y" : "ies"} failed:\n`);
  console.error(failures.join("\n\n"));
  console.error(
    "\nIf the change is intended, review it against tests/golden/corpus.json and run with --update."
  );
  process.exitCode = 1;
} else {
  assert.ok(true);
  console.log(`golden corpus OK (${entries.length} entries${UPDATE ? ", snapshots updated" : ""})`);
}
