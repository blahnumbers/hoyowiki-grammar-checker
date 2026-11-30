import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-domain-special-"));
const entryId = "900005";

const rewardsTable = `
<table><tbody>
  <tr><th>Награда</th><th>Количество</th></tr>
  <tr><td>Камень Истока</td><td>20</td></tr>
  <tr><td>Мора</td><td>1000</td></tr>
  <tr><td>Опыт</td><td>100</td></tr>
  <tr><td>Артефакт</td><td>1</td></tr>
  <tr><td>Материал</td><td>2</td></tr>
</tbody></table>`;

const elementsTable = `
<table><tbody>
  <tr><th>Элемент</th><th>Роль</th></tr>
  <tr><td>Пиро</td><td>Урон</td></tr>
  <tr><td>Гидро</td><td>Реакции</td></tr>
  <tr><td>Электро</td><td>Контроль</td></tr>
  <tr><td>Крио</td><td>Заморозка</td></tr>
</tbody></table>`;

const monsterTable = `
<table><tbody>
  <tr><th>Монстр</th><th>Количество</th></tr>
  <tr><td>Хиличурл</td><td>2</td></tr>
  <tr><td>Стрелок</td><td>1</td></tr>
  <tr><td>Маг</td><td>1</td></tr>
  <tr><td>Страж</td><td>1</td></tr>
</tbody></table>`;

const pageHtml = `<!doctype html><html><head><title>Храм Сокола - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / Храм Сокола</div>
<main>
  <div class="detail-header-common-describe">Особое подземелье в Мондштадте.</div>
  <div class="genshin-entry-child-page-module" id="10177_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тип: Особое подземелье. Регион: Мондштадт.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10178_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor">
      <img src="https://example.com/1.png" class="gallery-item">
      <img src="https://example.com/2.png" class="gallery-item">
      <img src="https://example.com/3.png" class="gallery-item">
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="10181_drop_material">
    <div class="entry-common-module-title">Трофеи</div>
    <div class="et-custom-editor">Награды за прохождение подземелья.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10185_textual_research">
    <div class="entry-common-module-title">Дополнительно</div>
    <div class="et-custom-editor"><h3>Особенности испытания</h3><p>Особенности.</p></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10179_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor"><h3>Награды</h3>${rewardsTable}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20002_customize">
    <div class="entry-common-module-title">Рекомендуемые элементы</div>
    <div class="et-custom-editor">${elementsTable}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20003_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">${monsterTable}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20004_customize">
    <div class="entry-common-module-title">Местоположение</div>
    <div class="et-custom-editor">Мондштадт, Вольфендом.</div>
  </div>
</main>
</body></html>`;

const gallery = JSON.stringify({
  list: [
    { key: "1", img: "https://example.com/1.png", imgDesc: "" },
    { key: "2", img: "https://example.com/2.png", imgDesc: "" },
    { key: "3", img: "https://example.com/3.png", imgDesc: "" }
  ]
});
const apiPage = {
  id: entryId,
  name: "Храм Сокола",
  menu_name: "Подземелье",
  desc: "<p>Особое подземелье в Мондштадте.</p>",
  version: "1",
  modules: [
    {
      id: "10177",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({
            list: [
              { key: "Тип:", value: ["<p>Особое подземелье</p>"] },
              { key: "Регион:", value: ["<p>Мондштадт</p>"] }
            ]
          })
        }
      ]
    },
    { id: "10178", name: "Галерея", components: [{ component_id: "gallery_character", data: gallery }] },
    { id: "10181", name: "Трофеи", components: [{ component_id: "drop_material", data: JSON.stringify({ list: [] }) }] },
    { id: "10185", name: "Дополнительно", components: [{ component_id: "textual_research", data: JSON.stringify({ list: [] }) }] }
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
      points: row.querySelector(".hwgc-rw-points")?.innerText || ""
    }))
  }));
  return { totals, modules };
});

console.log(JSON.stringify(result, null, 2));

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
const moduleByName = (name) => result.modules.find((module) => module.title === name);
const points = (name) => number(moduleByName(name)?.rows?.[0]?.points);

assert.equal(number(result.totals[0]), 360, "оригинал должен быть 360");
assert.equal(number(result.totals[1]), 190, "локализация должна быть 190");

assert.equal(points("Abstract"), 10, "Abstract должен быть 10");
assert.equal(points("Характеристики"), 10, "Attributes должен быть 10");
assert.equal(points("Галерея"), 30, "Галерея: 3 картинки × 10");
assert.equal(points("Трофеи"), 20, "Трофеи: 20");
assert.equal(points("Дополнительно"), 10, "Дополнительно: 10 за модуль");
assert.equal(points("Подробности"), 100, "Награды в подробностях: 5 строк × 20");
assert.equal(points("Рекомендуемые элементы"), 80, "Рекомендуемые элементы: 4 строки × 20");
assert.equal(points("Список монстров"), 80, "Список монстров: 4 строки × 20");
assert.equal(points("Местоположение"), 20, "Местоположение: 20");

assert.equal(moduleByName("Подробности")?.rows?.[0]?.qty, "5", "подробности: 5 строк наград");
assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("domain special rules OK");
