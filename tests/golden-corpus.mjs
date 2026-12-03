import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

// Internal golden corpus.  It is intentionally not part of `npm run test:reward`
// because it checks live HoYoWiki pages; run it manually with
// `npm run test:golden` after rule changes.  Editors never see this test.
//
// The first run (or `npm run test:golden:capture`) stores the rendered article
// and the API responses in tests/golden/fixtures.  Later runs replay those
// files without touching the network, so the corpus stays deterministic.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const fixturesDir = path.join(__dirname, "golden", "fixtures");
const corpus = JSON.parse(
  fs.readFileSync(path.join(__dirname, "golden", "corpus.json"), "utf8")
);

const CAPTURE =
  process.env.HWGC_CAPTURE === "1" || process.argv.includes("--capture");
const FORCE_LIVE =
  process.env.HWGC_GOLDEN_LIVE === "1" || process.argv.includes("--live");
const OFFLINE =
  !CAPTURE && !FORCE_LIVE && fs.existsSync(fixturesDir);

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-golden-"));
const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1440, height: 1000 },
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});
let worker = context.serviceWorkers()[0];
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
await worker.evaluate(async () => {
  await chrome.storage.sync.set({
    autoCheck: false,
    grammar: false,
    spelling: false,
    terms: false
  });
});

function fixturePath(entry) {
  return path.join(fixturesDir, `${entry.id}-${entry.lang}.json`);
}

function loadFixture(entry) {
  try {
    return JSON.parse(fs.readFileSync(fixturePath(entry), "utf8"));
  } catch (_) {
    return null;
  }
}

const fixtures = new Map(
  corpus.entries
    .map((entry) => [`${entry.id}|${entry.lang}`, loadFixture(entry)])
    .filter(([, fixture]) => fixture)
);
// The same entry may appear in more than one language, so the API fixtures are
// indexed by entry id and language instead of by id alone.
const apiFixtures = new Map();
for (const fixture of fixtures.values()) {
  for (const [lang, payload] of Object.entries(fixture.apis || {})) {
    apiFixtures.set(`${fixture.id}|${lang}`, payload);
  }
}

async function fetchPageJson(page, id, lang) {
  return page.evaluate(
    async ({ id, lang }) => {
      const response = await fetch(
        `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2?entry_page_id=${id}&lang=${lang}`,
        {
          credentials: "include",
          headers: { "x-rpc-language": lang, "x-rpc-wiki_app": "genshin" }
        }
      );
      return response.ok ? response.json() : null;
    },
    { id, lang }
  );
}

async function installOfflineRoutes() {
  // Registered first so the more specific routes below take precedence.
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (
      url.startsWith("chrome-extension://") ||
      url.startsWith("data:") ||
      url.startsWith("blob:")
    ) {
      return route.continue();
    }
    return route.abort();
  });
  await context.route(
    "https://sg-act-public-api.hoyolab.com/**",
    async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") {
        await route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": "https://wiki.hoyolab.com",
            "access-control-allow-credentials": "true",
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
      if (!payload) {
        await route.fulfill({
          status: 404,
          headers: {
            "access-control-allow-origin": "https://wiki.hoyolab.com",
            "access-control-allow-credentials": "true"
          },
          contentType: "application/json",
          body: JSON.stringify({ retcode: -1, message: "no fixture", data: null })
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: {
          "access-control-allow-origin": "https://wiki.hoyolab.com",
          "access-control-allow-credentials": "true"
        },
        contentType: "application/json",
        body: JSON.stringify(payload)
      });
    }
  );
  await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", async (route) => {
    const url = new URL(route.request().url());
    const match = url.pathname.match(/\/entry\/(\d+)/);
    const lang = url.searchParams.get("lang") || "en-us";
    const fixture = match
      ? fixtures.get(`${match[1]}|${lang}`) ||
        [...fixtures.values()].find((item) => item.id === match[1])
      : null;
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

async function seedChecklist() {
  const file = path.join(fixturesDir, "checklist.json");
  if (!fs.existsSync(file)) return;
  const stored = JSON.parse(fs.readFileSync(file, "utf8"));
  await worker.evaluate((data) => chrome.storage.local.set(data), stored);
}

async function openReward(page) {
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot,
    { timeout: 60000 }
  );
  if (OFFLINE) {
    // The replayed DOM is static, so there is nothing to wait for.
    await page.waitForTimeout(300);
  } else {
    await page.waitForTimeout(7000);
  }
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    (root?.querySelector("[data-action='open-floating']") ||
      root?.querySelector("[data-action='open']"))?.click();
  });
  await page.waitForTimeout(OFFLINE ? 200 : 600);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  if (OFFLINE) {
    await page.waitForFunction(
      () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod"),
      { timeout: 20000 }
    );
    // The static fixture renders quickly, but the reward engine still loads the
    // rule data and the English reference asynchronously.
    await page.waitForTimeout(7000);
    await waitForStableRows(page);
  } else {
    await page.waitForTimeout(9000);
    await waitForStableRows(page);
  }
}

// The panel renders module cards as the analysis completes, so the first card
// can appear before the rest.  Wait until the number of rows stops changing.
async function waitForStableRows(page) {
  let last = -1;
  let stable = 0;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const count = await page.evaluate(() => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      return root ? root.querySelectorAll(".hwgc-rw-rule").length : 0;
    }).catch(() => 0);
    if (count > 0 && count === last) {
      stable += 1;
      if (stable >= 2) return;
    } else {
      stable = 0;
      last = count;
    }
    await page.waitForTimeout(500);
  }
}

async function readRows(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) =>
      Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    return {
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });
}

async function readReward(entry) {
  await context.addCookies([
    { name: "mi18nLang", value: entry.lang, domain: ".hoyolab.com", path: "/" }
  ]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    `https://wiki.hoyolab.com/pc/genshin/entry/${entry.id}?lang=${entry.lang}`,
    { waitUntil: "domcontentloaded", timeout: 90000 }
  );
  await openReward(page);
  const result = await readRows(page);

  if (CAPTURE) {
    const saved = await page.evaluate(() => {
      const clone = document.body.cloneNode(true);
      for (const node of clone.querySelectorAll(
        "#hwgc-root, script, noscript, link"
      )) {
        node.remove();
      }
      return {
        title: document.title || "",
        html: clone.innerHTML || ""
      };
    });
    const langs = [...new Set([entry.lang, "en-us"])];
    const apis = {};
    for (const lang of langs) {
      const payload = await fetchPageJson(page, entry.id, lang);
      if (payload) apis[lang] = payload;
    }
    fs.mkdirSync(fixturesDir, { recursive: true });
    fs.writeFileSync(
      fixturePath(entry),
      JSON.stringify(
        { id: entry.id, lang: entry.lang, title: saved.title, html: saved.html, apis },
        null,
        1
      ),
      "utf8"
    );
  }

  await page.close();
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  return result;
}

if (OFFLINE) {
  await installOfflineRoutes();
  await seedChecklist();
}

for (const entry of corpus.entries) {
  if (OFFLINE && !fixtures.get(`${entry.id}|${entry.lang}`)) {
    throw new Error(
      `No fixture for ${entry.id}-${entry.lang}. Run npm run test:golden:capture first.`
    );
  }
  const result = await readReward(entry);
  console.log("GOLDEN", entry.id, entry.lang, JSON.stringify(result.rows));
  for (const expectation of entry.expect || []) {
    const rows = result.rows.filter((row) => row.name === expectation.name);
    if (expectation.count != null) {
      assert.equal(
        rows.length,
        expectation.count,
        `${entry.id}: ${expectation.name} count ${rows.length} != ${expectation.count}`
      );
    }
    if (expectation.points != null) {
      assert.equal(
        rows[0]?.points,
        expectation.points,
        `${entry.id}: ${expectation.name} points ${rows[0]?.points} != ${expectation.points}`
      );
    }
  }
}

if (CAPTURE) {
  const stored = await worker.evaluate(() =>
    chrome.storage.local.get(["translationChecklist", "translationChecklistMeta"])
  );
  if (stored && stored.translationChecklist) {
    fs.writeFileSync(
      path.join(fixturesDir, "checklist.json"),
      JSON.stringify(stored),
      "utf8"
    );
  }
}

await context.close();
console.log(OFFLINE ? "golden corpus OK (offline)" : "golden corpus OK");
