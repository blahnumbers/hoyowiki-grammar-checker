import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-media-"));
const entryId = "11162";
const auditId = "auditmedia1";

const entryHtml = (index) => `
  <table><tbody><tr>
    <td><img src="https://example.com/${index}.png"></td>
    <td>
      <h3>Media entry ${index}</h3>
      <p>3 августа 2026. Short description of the media entry number ${index}.</p>
      <a href="https://www.hoyolab.com/article/${index}">HoYoLab</a>
    </td>
  </tr></tbody></table>`;

const page = (version, count) => ({
  id: entryId,
  name: "Одетта",
  desc: "",
  version,
  menu_name: "Галерея персонажей",
  filter_values: {},
  modules: [
    {
      id: "67",
      name: "Медиа",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: Array.from({ length: count }, (_, i) => entryHtml(i + 1)).join("") })
        }
      ]
    }
  ]
});

const oldPage = page("1", 1);
const newPage = page("2", 3);

const scores = {
  scores: [
    {
      module_id: "67",
      module_name: "Медиа",
      default_scores: [
        { type: "FirstTimeEditing", score: "0", min_score: "50", max_score: "50" },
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
  const card = root.querySelector(".hwgc-rw-mod.audit");
  return card
    ? {
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        counts: card.querySelector(".hwgc-rw-counts")?.innerText || "",
        points: number(card.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(card.querySelector(".hwgc-rw-loc")?.innerText)
      }
    : null;
});

console.log("AUDIT MEDIA", JSON.stringify(result));
assert.equal(result?.title, "Медиа", "нет карточки Медиа");
assert.equal(result?.points, 100, `2 новых медиа-блока должны стоить 100: ${result?.points}`);
assert.equal(result?.loc, 80, `локализация 2 блоков должна быть 80: ${result?.loc}`);
assert.match(result?.counts || "", /таблицы 1→3/, `неверный счётчик таблиц: ${result?.counts}`);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("audit media OK");
