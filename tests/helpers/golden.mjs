// Golden snapshots: comparing the reward panel's rows and totals, and
// serving the captured articles (tests/golden/fixtures) to a browser.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const fixturesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "golden", "fixtures");

/** A captured article, by key: "<entry id>-<lang>", e.g. "2850-en-us". */
export function readFixture(key) {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, `${key}.json`), "utf8"));
}

/**
 * Serve captured articles to a browser context: the article pages, their
 * API payloads, an anonymous user.  Every other request is aborted.
 */
export async function routeFixtures(context, fixtures) {
  const pages = new Map();
  const apis = new Map();
  for (const fixture of fixtures) {
    pages.set(`${fixture.id}-${fixture.lang}`, fixture);
    // The same entry may appear in several languages, so API payloads are
    // indexed by entry id and language.
    for (const [lang, payload] of Object.entries(fixture.apis || {})) {
      apis.set(`${fixture.id}|${lang}`, payload);
    }
  }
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
    const payload = apis.get(`${id}|${lang}`);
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
    const fixture = pages.get(`${id}-${lang}`);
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
}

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
