import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-monster-header-"));
const entryId = "900903";

const dataRows = (first) => `
  <tr><td>${first}</td><td>38</td></tr>
  <tr><td>Большой хиличурл</td><td>38</td></tr>
  <tr><td>Пиро стрелок</td><td>54</td></tr>
  <tr><td>Митачурл</td><td>71</td></tr>`;

const pageHtml = `<!doctype html><html><head><title>Святилище мастерства - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / Святилище мастерства</div>
<main>
  <div class="detail-header-common-describe">Подземелье мастерства в Мондштадте.</div>
  <div class="genshin-entry-child-page-module" id="10177_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тип: Подземелье мастерства. Регион: Мондштадт.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20001_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>${dataRows("Пиро хиличурл")}</tbody></table>
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="20002_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>
        <tr><td>Монстр</td><td>Уровень</td></tr>
        ${dataRows("Крио хиличурл")}
      </tbody></table>
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="20003_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>
        <tr>
          <td><p><strong><span>Монстр</span></strong></p></td>
          <td><p><strong><span>Уровень</span></strong></p></td>
        </tr>
        <tr><td><p><div class="custom-entry-wrapper">Пиро хиличурл</div></p></td><td><p>38</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Большой хиличурл</div></p></td><td><p>38</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Пиро стрелок</div></p></td><td><p>54</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Митачурл</div></p></td><td><p>71</p></td></tr>
      </tbody></table>
    </div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Святилище мастерства",
  menu_name: "Подземелье",
  desc: "<p>Подземелье мастерства в Мондштадте.</p>",
  version: "1",
  modules: [
    { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }] },
    { id: "20001", name: "Список монстров", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] },
    { id: "20002", name: "Список монстров", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] },
    { id: "20003", name: "Список монстров", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] }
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

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route(
  "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**",
  (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
    })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod"),
  { timeout: 30000 }
);
await page.waitForTimeout(900);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
    title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
    rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
      points: row.querySelector(".hwgc-rw-points")?.innerText || ""
    }))
  }));
});
console.log(JSON.stringify(result, null, 2));

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
const monsters = result.filter((module) => /Список монстров/i.test(module.title));
assert.equal(monsters.length, 3, `ожидались три модуля монстров: ${JSON.stringify(result)}`);
for (const module of monsters) {
  const row = module.rows.find((item) => /Monster List/i.test(item.name));
  assert.ok(row, `нет строки Monster List: ${JSON.stringify(module)}`);
  assert.equal(number(row.qty), 4, `должно быть 4 строки данных: ${row.qty}`);
  assert.equal(number(row.points), 80, `4 строки × 20 = 80, получено ${row.points}`);
}

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("monster header OK");
