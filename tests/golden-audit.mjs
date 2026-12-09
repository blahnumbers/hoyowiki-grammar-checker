// Cross-mode check: the moderator audit must pay what the article view pays.
//
// Each golden fixture is replayed as an audit of a first fill: the published
// revision is the real page with no modules, the pending revision is the real
// page.  The audit totals must equal the article-view totals recorded in the
// golden snapshot.
//
// Only scoring that is unified across modes is checked.  UNIFIED lists whole
// categories (totals must match); UNIFIED_MODULES lists modules of other
// categories (that module's amounts must match).  Add to them when scoring
// moves to shared code.
//
//   node tests/golden-audit.mjs                 a sample (one article per
//                                               category and language;
//                                               golden-node.mjs audits every
//                                               article on Node)
//   node tests/golden-audit.mjs --all           every article
//   node tests/golden-audit.mjs --only 11990-ru-ru
//   node tests/golden-audit.mjs --report        every entry, per-module
//                                               differences, never fails
//   node tests/golden-audit.mjs --rows          --report with the rows of
//                                               each differing module

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension, clickPanelAction } from "./helpers/extension.mjs";
import { browserSample } from "./helpers/golden.mjs";

// Every category is scored by the same rules in every mode (2026-12-06):
// all entries are checked.
const UNIFIED = { has: () => true };
const UNIFIED_MODULES = {};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const goldenDir = path.join(__dirname, "golden");
const corpus = JSON.parse(fs.readFileSync(path.join(goldenDir, "corpus.json"), "utf8"));
const argv = process.argv.slice(2);
const onlyIndex = argv.indexOf("--only");
const ONLY = onlyIndex >= 0 ? argv[onlyIndex + 1] : "";
const REPORT = argv.includes("--report") || argv.includes("--rows");
const ROWS = argv.includes("--rows");
const key = (entry) => `${entry.id}-${entry.lang}`;
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const ALL = argv.includes("--all") || REPORT || Boolean(ONLY);
const matching = corpus.entries.filter(
  (entry) =>
    (REPORT || ((UNIFIED.has(entry.category) || UNIFIED_MODULES[entry.category]))) &&
    (!ONLY || key(entry) === ONLY)
);
const entries = ALL ? matching : browserSample(matching);
if (!entries.length) throw new Error(`No unified corpus entry matches ${ONLY || "(all)"}`);

// One browser per parallel worker: the article language is a browser-wide
// cookie, and the routes serve the article that browser is auditing.
async function launchAudit(index) {
const { context, worker } = await launchExtension({ name: `golden-audit-${index}` });
// The same frozen check list as tests/golden-corpus.mjs (lore and dialogue
// rows), so both modes read the same sheet values.
const checklistFile = path.join(goldenDir, "fixtures", "checklist.json");
if (fs.existsSync(checklistFile)) {
  await worker.evaluate((data) => chrome.storage.local.set(data), readJson(checklistFile));
}

const slot = { current: null };
await context.route("**/*", (route) => {
  const url = route.request().url();
  if (/^(chrome-extension|data|blob):/.test(url)) return route.continue();
  return route.abort();
});
await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Audit</h1><iframe id="auditContentIframe" src="/pc/genshin/entry/${slot.current.entry.id}?audit_lang=${slot.current.entry.lang}"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html><body><main><h1>Entry</h1></main></body></html>"
  })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const request = route.request();
  const cors = {
    "access-control-allow-origin": "https://wiki.hoyolab.com",
    "access-control-allow-credentials": "true"
  };
  if (request.method() === "OPTIONS") {
    return route.fulfill({
      status: 204,
      headers: { ...cors, "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" }
    });
  }
  const url = new URL(request.url());
  const lang = url.searchParams.get("lang") || slot.current.entry.lang;
  let data = null;
  if (url.pathname.endsWith("/get_audit_content")) {
    data = { page: slot.current.page, audit_scores: {} };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    // The published revision in the audit language is empty (first fill);
    // the English reference is the real English page.
    data = lang === slot.current.entry.lang ? { page: slot.current.emptyPage } : slot.current.fixture.apis[lang]?.data || null;
  } else if (url.pathname.endsWith("/score/default_module_score")) {
    // The real endpoint lists Abstract (module 0), which is not a page
    // module; limits are irrelevant (rewards ignore HoYoWiki caps).
    data = { scores: [{ module_id: "0", module_name: "Abstract", default_scores: [] }] };
  }
  return route.fulfill({
    status: 200,
    headers: cors,
    contentType: "application/json",
    body: JSON.stringify(data ? { retcode: 0, message: "OK", data } : { retcode: -1, message: "no fixture", data: null })
  });
});
return { context, slot };
}

async function readAudit(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
    const total = (selector) => {
      const node = root?.querySelector(selector);
      return node ? { min: number(node.dataset.rwMin), max: number(node.dataset.rwMax) } : null;
    };
    return {
      modules: [...(root?.querySelectorAll(".hwgc-rw-mod.audit") || [])].map((card) => {
        const points = card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points");
        return {
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText.trim() || "",
          rows: [...card.querySelectorAll(".hwgc-rw-audit-section")].map(
            (row) => `${row.firstElementChild?.innerText.trim() || ""} ${row.getAttribute("data-rw-score")}`
          ),
          score: number(points?.dataset.rwScore),
          loc: number(points?.dataset.rwLocScore)
        };
      }),
      orig: total("[data-rw='summary'] .hwgc-rw-total:not(.loc)"),
      loc: total("[data-rw='summary'] .hwgc-rw-total.loc")
    };
  });
}

const failures = [];
async function runEntry(context, slot, entry) {
  const fixture = readJson(path.join(goldenDir, "fixtures", `${key(entry)}.json`));
  const snapshot = readJson(path.join(goldenDir, "snapshots", `${key(entry)}.json`));
  const pageJson = fixture.apis[entry.lang].data.page;
  slot.current = {
    entry,
    fixture,
    page: pageJson,
    emptyPage: { ...pageJson, desc: "", modules: [], version: "0" }
  };
  await context.addCookies([{ name: "mi18nLang", value: entry.lang, domain: ".hoyolab.com", path: "/" }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // HWGC_DEBUG=1: print the page's console (debugging the extension).
  if (process.env.HWGC_DEBUG) page.on("console", (message) => console.log(`  [page] ${message.text()}`));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/9${entry.id}?audit_lang=${entry.lang}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForFunction(() => document.querySelector("#hwgc-root")?.shadowRoot, null, { timeout: 30000 });
  await clickPanelAction(page, "open-floating", "open");
  await page.waitForTimeout(250);
  await clickPanelAction(page, "view-reward");
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw='summary'] .hwgc-rw-total[data-rw-min]"),
    null,
    { timeout: 30000 }
  );
  // Let late requests (English reference) settle, then read twice.
  let audit = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.waitForTimeout(400);
    const next = await readAudit(page);
    if (audit && JSON.stringify(audit) === JSON.stringify(next)) break;
    audit = next;
  }
  await page.close();

  if (REPORT) {
    // Article-view amounts per module (snapshot rows) next to the audit's.
    const article = new Map();
    for (const row of snapshot.rows.filter((item) => item.included)) {
      const current = article.get(row.module) || { orig: 0, loc: 0 };
      current.orig += row.min;
      current.loc += row.locMin;
      article.set(row.module, current);
    }
    const lines = [];
    const audited = new Map(audit.modules.map((module) => [module.title, module]));
    for (const title of new Set([...article.keys(), ...audited.keys()])) {
      const a = article.get(title) || { orig: 0, loc: 0 };
      const b = audited.get(title) || { score: 0, loc: 0 };
      if (a.orig !== b.score || a.loc !== b.loc) {
        lines.push(`    ${title}: article ${a.orig}/${a.loc}, audit ${b.score}/${b.loc}`);
        if (ROWS) {
          for (const row of snapshot.rows.filter((item) => item.included && item.module === title)) {
            lines.push(`        article: ${row.name} x${row.qty} ${row.min}`);
          }
          for (const row of b.rows || []) lines.push(`        audit:   ${row}`);
        }
      }
    }
    const totals = `article ${snapshot.totals.orig.min}/${snapshot.totals.loc.min}, audit ${audit.orig?.min}/${audit.loc?.min}`;
    console.log(`${lines.length ? "DIFF" : "same"} ${key(entry)} (${entry.category}): ${totals}`);
    if (lines.length) console.log(lines.join("\n"));
    if (errors.length) console.log(`    page errors: ${errors.join("; ")}`);
    return;
  }
  // The audit suggests one number per module: the lower end of a sheet
  // range (the moderator may raise it), so the lower ends are compared.
  let expected = { orig: snapshot.totals.orig.min, loc: snapshot.totals.loc.min };
  let actual = { orig: audit.orig?.min, loc: audit.loc?.min };
  const modulePattern = UNIFIED.has(entry.category) ? null : UNIFIED_MODULES[entry.category];
  if (modulePattern) {
    const rows = snapshot.rows.filter((row) => row.included && modulePattern.test(row.module));
    const sum = (field) => rows.reduce((total, row) => total + row[field], 0);
    expected = { module: rows[0]?.module || "", orig: sum("min"), loc: sum("locMin") };
    const audited = audit.modules.find((module) => modulePattern.test(module.title));
    actual = { module: audited?.title || "", orig: audited?.score || 0, loc: audited?.loc || 0 };
  }
  if (errors.length) failures.push(`${key(entry)}: page errors: ${errors.join("; ")}`);
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    failures.push(
      `${key(entry)} (${entry.category}): audit ${JSON.stringify(actual)} != article ${JSON.stringify(expected)}\n` +
        audit.modules.map((module) => `    ${module.title}: ${module.score} / ${module.loc}`).join("\n")
    );
  } else {
    console.log(`ok ${key(entry)} audit = article ${JSON.stringify(expected)}`);
  }
}

// HWGC_GOLDEN_JOBS sets the number of browsers (default 3).
const jobs = Math.max(1, Number(process.env.HWGC_GOLDEN_JOBS) || 3);
const queue = [...entries];
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async (_, index) => {
    const { context, slot } = await launchAudit(index);
    try {
      while (queue.length) await runEntry(context, slot, queue.shift());
    } finally {
      await context.close();
    }
  })
);
failures.sort();
if (failures.length) {
  console.error(`\n${failures.length} entr${failures.length === 1 ? "y" : "ies"} differ between audit and article view:\n`);
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} else {
  assert.ok(true);
  console.log(`audit matches article view (${entries.length} entries)`);
}
