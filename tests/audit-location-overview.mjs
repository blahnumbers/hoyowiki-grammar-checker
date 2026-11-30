import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-location-"));
const entryId = "13738";
const auditId = "auditlocation1";

const detailsHtml = (tables) =>
  Array.from(
    { length: tables },
    (_, index) => `
      <h3>Раздел ${index + 1}</h3>
      <table><tbody>
        <tr><td>Заголовок ${index + 1}</td></tr>
        <tr><td><custom-entry name="Запись ${index + 1}" epid="${
          index + 1
        }" amount="0"></custom-entry></td></tr>
      </tbody></table>`
  ).join("") +
  `
    <h3>Карта</h3>
    <table><tbody><tr><td><custom-map url="https://act.hoyolab.com/ys/app/interactive-map/index.html"></custom-map></td></tr></tbody></table>`;

const page = (version, tables) => ({
  id: entryId,
  name: "Крылатый пик",
  desc: "",
  version,
  menu_name: "Definitions",
  filter_values: {
    proper_noun_type: {
      key: null,
      value_types: [
        {
          enum_string: "",
          icon: "",
          id: "3022",
          mi18n_key: "filter_3022",
          value: "Название места"
        }
      ],
      values: []
    }
  },
  modules: [
    {
      id: "72",
      name: "Подробности",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: detailsHtml(tables) }) }
      ]
    }
  ]
});

const oldPage = page("1", 0);
oldPage.modules[0].components[0].data = JSON.stringify({ data: "" });
oldPage.filter_values = { proper_noun_type: { key: null, value_types: [], values: [] } };
const newPage = page("2", 2);

const scores = {
  scores: [
    {
      module_id: "72",
      module_name: "Overview",
      default_scores: [
        { type: "FirstTimeEditing", score: "0", min_score: "100", max_score: "200" },
        { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
        { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
        { type: "Non", score: "0", min_score: "0", max_score: "0" },
        { type: "AddNewContent", score: "0", min_score: "10", max_score: "500" }
      ]
    }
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
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1></main></body></html>`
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
await pageTab.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await pageTab.waitForTimeout(1400);
await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await pageTab.waitForTimeout(300);
await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await pageTab.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
  { timeout: 30000 }
);
await pageTab.waitForTimeout(800);

const result = await pageTab.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.innerText)
  }));
  const card = root.querySelector(".hwgc-rw-mod.audit");
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    card: card
      ? {
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
          points: number(card.querySelector(".hwgc-rw-points")?.innerText),
          loc: number(card.querySelector(".hwgc-rw-loc")?.innerText)
        }
      : null
  };
});

console.log("AUDIT LOCATION", JSON.stringify(result));
assert.equal(result.card?.title, "Подробности", "нет карточки Подробности");
assert.equal(
  result.card?.points,
  60,
  `2 записи и карта должны стоить 60: ${result.card?.points}`
);
assert.equal(
  result.card?.loc,
  30,
  `локализация 3 строк должна быть 30: ${result.card?.loc}`
);
assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);

await context.close();
console.log("audit location overview OK");
