import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-resource-tutorial-"));
const entryId = "900201";

const tutorialTable = `
<table><tbody>
  <tr><th>Шаг</th><th>Описание</th></tr>
  <tr><td><img src="https://example.com/1a.png"><img src="https://example.com/1b.png"></td><td>Настройка параметров фотокамеры.</td></tr>
  <tr><td><img src="https://example.com/2a.png"><img src="https://example.com/2b.png"></td><td>Настройка ракурса и позиции.</td></tr>
  <tr><td><img src="https://example.com/3a.png"><img src="https://example.com/3b.png"></td><td>Фотографирование с камерой.</td></tr>
  <tr><td><img src="https://example.com/4a.png"><img src="https://example.com/4b.png"></td><td>Изменение настроек камеры.</td></tr>
</tbody></table>`;

const pageHtml = `<!doctype html><html><head><title>Фотокамера «Сила стоп-кадра» - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Ресурсы Тейвата / Фотокамера «Сила стоп-кадра»</div>
<main>
  <div class="detail-header-common-describe">Инструмент для создания снимков.</div>
  <div class="genshin-entry-child-page-module" id="13_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Имя: Фотокамера «Сила стоп-кадра». Тип: Инструмент.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="41_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">
      <h3>Обучение</h3>
      ${tutorialTable}
    </div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Фотокамера «Сила стоп-кадра»",
  menu_name: "Ресурсы Тейвата",
  desc: "<p>Инструмент для создания снимков.</p>",
  version: "1",
  modules: [
    {
      id: "13",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({
            list: [
              { key: "Имя:", value: ["<p>Фотокамера «Сила стоп-кадра»</p>"] },
              { key: "Тип:", value: ["<p>Инструмент</p>"] }
            ]
          })
        }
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

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**", (route) =>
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
await page.waitForTimeout(1500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((item) => item.innerText);
  const modules = [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
    title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
    rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
      points: row.querySelector(".hwgc-rw-points")?.innerText || "",
      loc: row.querySelector(".hwgc-rw-loc")?.innerText || ""
    }))
  }));
  return { totals, modules };
});

console.log(JSON.stringify(result, null, 2));

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
const properties = result.modules.find((module) => module.title === "Подробности");
const tutorial = properties?.rows?.find((row) => /Tutorial/i.test(row.name));

assert.ok(tutorial, "не найдена строка Tutorials в модуле Подробности");
assert.equal(tutorial.qty, "1", "обучение: 4 строки таблицы");
assert.equal(number(tutorial.points), 20, "обучение: 4 × 10 = 40");
assert.equal(number(tutorial.loc), 10, "обучение: локализация 10 за раздел");
assert.equal(number(result.totals[0]), 40, "оригинал: Abstract 10 + Attributes 10 + обучение 40");
assert.equal(number(result.totals[1]), 30, "локализация: 10 + 10 + 10");
assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);

await context.close();
console.log("resource tutorial OK");
