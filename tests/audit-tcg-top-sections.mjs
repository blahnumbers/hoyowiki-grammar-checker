import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-tcg-audit-"));
const entryId = "901102";
const auditId = "tcgaudit123456";

const baseInfo = (lines) =>
  JSON.stringify({
    list: lines.map((value, index) => ({ key: `Field ${index + 1}`, value: [`<p>${value}</p>`] }))
  });

const page = (version, desc, attributes) => ({
  id: entryId,
  name: "Varka",
  desc: `<p>${desc}</p>`,
  version,
  menu_name: "Character Cards",
  filter_values: {
    card_character_element: {
      value_types: [{ id: "2164", mi18n_key: "filter_2164", value: "Anemo" }],
      values: ["Anemo"]
    }
  },
  modules: [
    {
      id: "47",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: baseInfo(attributes) }]
    }
  ]
});

const oldPage = page("1", "Original abstract", ["Varka", "HP: 12"]);
const newPage = page("2", "Original abstract with a new sentence", ["Varka", "HP: 12", "Energy: 3"]);

const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "0", module_name: "Abstract", default_scores: defaults(20, 20) },
    { module_id: "47", module_name: "Attributes", default_scores: defaults(20, 20) }
  ]
};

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
  await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
});
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Audit</h1></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (url.pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const pageTab = await context.newPage();
const errors = [];
pageTab.on("pageerror", (error) => errors.push(error.message));
await pageTab.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=en-us`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await pageTab.waitForTimeout(1600);
await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await pageTab.waitForTimeout(300);
await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await pageTab.waitForTimeout(4000);

const result = await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  return [...(root ? root.querySelectorAll(".hwgc-rw-mod.audit") : [])].map((card) => ({
    title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
    points: number(card.querySelector(".hwgc-rw-points")?.innerText),
    loc: number(card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-loc")?.innerText)
  }));
});

console.log("TCG AUDIT", JSON.stringify(result));
const byTitle = (name) => result.find((row) => row.title === name);
assert.equal(byTitle("Abstract")?.points, 10, `Abstract addition must be 10: ${JSON.stringify(result)}`);
assert.equal(byTitle("Abstract")?.loc, 10, `Abstract localization must be 10: ${JSON.stringify(result)}`);
assert.equal(byTitle("Attributes")?.points, 10, `Attributes addition must be 10: ${JSON.stringify(result)}`);
assert.equal(byTitle("Attributes")?.loc, 10, `Attributes localization must be 10: ${JSON.stringify(result)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("tcg audit top sections OK");
