import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-domain-quest-"));
const entryId = "10920";
const auditId = "auditdomainquest1";

const detailsHtml = `
  <h3>Рекомендуемые элементы</h3>
  <table><tbody><tr><td><custom-entry name="Пиро" epid="1" amount="0"></custom-entry></td></tr></tbody></table>`;

const page = (version, content) => ({
  id: entryId,
  name: "Фантом Светилища",
  desc: "",
  version,
  menu_name: "Domain",
  filter_values: {},
  modules: [
    {
      id: "1",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({ list: [{ key: "Type", value: ["<p>Quest Domain</p>"] }] })
        }
      ]
    },
    {
      id: "72",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: content }) }]
    }
  ]
});

const oldPage = page("1", "");
const newPage = page("2", detailsHtml);

const scores = {
  scores: [
    {
      module_id: "72",
      module_name: "Подробности",
      default_scores: [
        { type: "FirstTimeEditing", score: "0", min_score: "20", max_score: "20" },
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
    body: `<!doctype html><html lang="ru"><body><main><h1>Аудит</h1></main></body></html>`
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
    button: root.querySelector("[data-rw-action='audit-refresh']")?.innerText || "",
    card: card
      ? {
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
          points: number(card.querySelector(".hwgc-rw-points")?.innerText),
          sections: [...card.querySelectorAll(".hwgc-rw-audit-section")].map((row) => ({
            title: row.querySelector("span")?.innerText || "",
            points: number(row.querySelector("b")?.innerText)
          }))
        }
      : null
  };
});

console.log("AUDIT DOMAIN QUEST", JSON.stringify(result));
assert.equal(result.card?.title, "Подробности", "нет карточки Подробности");
assert.ok(
  result.card.sections.some((row) => /Рекомендуемые элементы/i.test(row.title) && row.points === 20),
  `нет секции «Рекомендуемые элементы» на 20: ${JSON.stringify(result.card.sections)}`
);
assert.equal(result.card?.points, 20, `награда модуля должна быть 20: ${result.card?.points}`);
assert.equal(result.original, 20, `общая награда должна быть 20, а не 0: ${result.original}`);
assert.match(result.button, /Обновить/, `кнопка должна называться «Обновить»: ${result.button}`);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("audit domain quest OK");
