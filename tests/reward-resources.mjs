import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-resources-"));

const simpleTable = (rows = 1, cells = 2) =>
  `<table><tbody>${Array.from({ length: rows }, (_, index) =>
    `<tr>${Array.from({ length: cells }, (_, cell) =>
      `<td>Cell ${index + 1}-${cell + 1}</td>`
    ).join("")}</tr>`
  ).join("")}</tbody></table>`;

const entryWith = (id, filterId, propertiesHtml) => ({
  id,
  page: `<!doctype html><html lang="ru"><head><title>Teyvat Resource</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Ресурсы Тейвата / Ресурс</div>
  <div class="genshin-entry-child-page-module" id="13_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Ресурс.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="39_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${propertiesHtml}</div>
  </div>
</main></body></html>`,
  api: {
    id,
    name: "Тестовый ресурс",
    menu_name: "Ресурсы Тейвата",
    desc: "<p>Ресурс.</p>",
    version: "1",
    filter_values: {
      test_filter: {
        value_types: [{ id: String(filterId), value: "test", mi18n_key: "" }]
      }
    },
    modules: [
      {
        id: "13",
        name: "Характеристики",
        components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
      },
      {
        id: "39",
        name: "Подробности",
        components: [{ component_id: "customize", data: JSON.stringify({ data: propertiesHtml }) }]
      }
    ]
  }
});

const forgingFour = Array.from({ length: 4 }, () => simpleTable(2)).join("");
const resourceRulesHtml = `
  <h2>Ковка</h2>${forgingFour}
  <h2>Приготовление</h2>${simpleTable(2)}
  <h2>Алхимия</h2>${simpleTable(2)}${simpleTable(2)}
  <h2>Другие способы получения</h2>${simpleTable(2, 2)}
  <h2>Покупка у торговцев</h2>
    <table><tbody>
      <tr><th>????????</th><th>??????????</th></tr>
      <tr><td>Первый</td><td>1</td></tr>
      <tr><td>Второй</td><td>2</td></tr>
      <tr><td>Третий</td><td>3</td></tr>
    </tbody></table>
  <h2>Преобразование</h2>
    <table><tbody>
      <tr><th>????????</th><th>??????</th></tr>
      <tr><td>Первый</td><td>Рецепт 1</td></tr>
      <tr><td>Второй</td><td>Рецепт 2</td></tr>
    </tbody></table>
  <h2>Местоположение</h2>
    <table><tbody><tr><td><custom-image url="https://example.com/map.png"></custom-image></td></tr></tbody></table>
  <h2>Обучение</h2>${simpleTable(4)}
  <h2>Получение</h2>${simpleTable(2)}
  <h2>Использование</h2>${simpleTable(2)}
  <h2>Связанные предметы</h2>${simpleTable(1)}
  <h2>Возвышение оружия</h2>${simpleTable(2)}
  <h2>Возвышение персонажей</h2>${simpleTable(2)}
  <h2>Возвышение талантов</h2>${simpleTable(2)}
  <h2>Изготовление декора</h2>${simpleTable(2)}
  <h2>Конвертация</h2>${simpleTable(2)}
  <h2>Обмен</h2>${simpleTable(2)}
  <h2>Обмен Звёздной пыли в магазине Паймон</h2>${simpleTable(2)}
  <h2>Обмен Звёздного блеска в магазине Паймон</h2>${simpleTable(2)}
  <h2>Обмен Камней Истока в магазине Паймон</h2>${simpleTable(2)}
  <h2>Уровень исследовательского потенциала</h2>${simpleTable(4)}
  <h2>Доступные материалы</h2>${simpleTable(2)}
  <h2>Событие «Тест»</h2>${simpleTable(5)}`;

const eventExpHtml = Array.from(
  { length: 5 },
  (_, index) => `<h2>Событие ${index + 1}</h2>${simpleTable(5)}`
).join("");

const splitEventHtml = `
  <h2>Событие «Разделённое»</h2>
  ${simpleTable(5)}
  ${simpleTable(1)}`;

const specialCurrencyHtml = `
  <h2>Награды</h2>
  <table><tbody>
    <tr><th>???????</th><th>??????????</th></tr>
    <tr><td>1</td><td>1</td></tr>
    <tr><td>2</td><td>1</td></tr>
    <tr><td>3</td><td>1</td></tr>
  </tbody></table>
  <h2>Сокровищница мириад мелодий</h2>
  <table><tbody>
    <tr><th>????</th><th>?????????</th></tr>
    <tr><td>1</td><td>1</td></tr>
    <tr><td>2</td><td>1</td></tr>
  </tbody></table>
  <h2>Связанные предметы</h2>${simpleTable(1)}`;

const methodsHtml = `
  <h2>Способы получения</h2>
  <table><tbody>
    <tr><td>Уровень дружбы 6</td><td><custom-entry name="A" epid="1"></custom-entry></td></tr>
    <tr><td>Задания мира</td><td><custom-entry name="B" epid="2"></custom-entry></td></tr>
    <tr><td>Истории путешествий</td><td><custom-entry name="C" epid="3"></custom-entry></td></tr>
    <tr><td>Исследование</td><td>Сундук</td></tr>
    <tr><td>Подношение</td><td><custom-entry name="D" epid="4"></custom-entry></td></tr>
  </tbody></table>
  <h2>Способы получения</h2>
  <table><tbody>
    <tr><td>Магазин Паймон</td><td>Повышение ранга приключений и уровня мира</td></tr>
    <tr><td><custom-entry name="E" epid="5"></custom-entry></td><td><custom-entry name="F" epid="6"></custom-entry></td></tr>
    <tr><td>Возвышение персонажей</td><td>Почта</td></tr>
    <tr><td>Завершение глав</td></tr>
  </tbody></table>`;

const fireworkHtml = `
  <h2>Событие «Фейерверк»</h2>${simpleTable(3)}
  <h2>Фейерверк</h2>${simpleTable(1)}`;

const entries = {
  "903201": entryWith("903201", "4207", resourceRulesHtml),
  "903202": entryWith("903202", "4229", eventExpHtml),
  "903203": entryWith("903203", "4229", splitEventHtml),
  "903204": entryWith("903204", "4226", specialCurrencyHtml),
  "903205": entryWith("903205", "", methodsHtml),
  "903206": entryWith("903206", "4233", fireworkHtml)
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
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const id = new URL(route.request().url()).pathname.split("/").pop();
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: entries[id].page
  });
});
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  if (!url.pathname.endsWith("/entry_page_v2")) {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
    });
  }
  const id = url.searchParams.get("entry_page_id");
  const lang = url.searchParams.get("lang");
  const entry = entries[id];
  const page =
    lang === "en-us"
      ? {
          id,
          name: "Test Resource",
          menu_name: "Teyvat's Resources",
          filter_values: entry.api.filter_values,
          modules: entry.api.modules.map((m) => ({ ...m, name: m.name }))
        }
      : entry.api;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page } })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function readReward(id) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${id}?lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(3000);
  const result = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    return {
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });
  await page.close();
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  return result;
}

const row = (result, name) => result.rows.find((item) => item.name === name);

const rules = await readReward("903201");
console.log("RESOURCE RULES", JSON.stringify(rules));
assert.equal(row(rules, "Forging")?.qty, "4", `four forging tables: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Forging")?.points, 80, `4 forging tables × 20: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Purchases")?.points, 30, `3 merchant rows × 10: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Purchases")?.loc, 15, `3 merchant rows × 5: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Other Ways")?.points, 40, `4 other-way cells × 10: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Transmutation")?.points, 20, `2 transmutation rows × 10: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Location")?.points, 20, `location with image: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Tutorials")?.points, 20, `tutorial per table: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Events")?.points, 50, `awakening event 50: ${JSON.stringify(rules.rows)}`);
assert.equal(row(rules, "Exploration Potential")?.points, 50, `exploration 50: ${JSON.stringify(rules.rows)}`);

const eventExp = await readReward("903202");
console.log("RESOURCE EVENT EXP", JSON.stringify(eventExp));
const eventExpRows = eventExp.rows.filter((item) => item.name === "Events");
assert.equal(eventExpRows.length, 5, `five event tables: ${JSON.stringify(eventExp.rows)}`);
assert.equal(eventExpRows.reduce((sum, item) => sum + item.points, 0), 500, `5 events x 100: ${JSON.stringify(eventExp.rows)}`);
assert.equal(eventExpRows.reduce((sum, item) => sum + item.loc, 0), 350, `5 events x 70: ${JSON.stringify(eventExp.rows)}`);

const splitEvent = await readReward("903203");
console.log("RESOURCE SPLIT EVENT", JSON.stringify(splitEvent));
assert.equal(row(splitEvent, "Events")?.qty, "1", `large+small tables are one event: ${JSON.stringify(splitEvent.rows)}`);
assert.equal(row(splitEvent, "Events")?.points, 100, `one event 100: ${JSON.stringify(splitEvent.rows)}`);

const currency = await readReward("903204");
console.log("RESOURCE CURRENCY", JSON.stringify(currency));
assert.equal(row(currency, "Rewards")?.qty, "3", `3 reward rows: ${JSON.stringify(currency.rows)}`);
assert.equal(row(currency, "Rewards")?.loc, 30, `3 reward rows × 10 localization: ${JSON.stringify(currency.rows)}`);
const rewardRows = currency.rows.filter((item) => item.name === "Rewards");
assert.equal(rewardRows.reduce((sum, item) => sum + item.points, 0), 50, `3+2 reward rows: ${JSON.stringify(currency.rows)}`);
assert.equal(rewardRows.reduce((sum, item) => sum + item.loc, 0), 50, `3+2 reward rows loc: ${JSON.stringify(currency.rows)}`);

const methods = await readReward("903205");
console.log("RESOURCE METHODS", JSON.stringify(methods));
const methodRows = methods.rows.filter((item) => item.name === "Ways to Obtain");
assert.equal(methodRows.length, 2, `two ways tables: ${JSON.stringify(methods.rows)}`);
assert.ok(
  methodRows.some((item) => item.qty === "5" && item.points === 100 && item.loc === 50),
  `key-value methods row: ${JSON.stringify(methods.rows)}`
);
assert.ok(
  methodRows.some((item) => item.qty === "7" && item.points === 70),
  `cell methods row: ${JSON.stringify(methods.rows)}`
);

const firework = await readReward("903206");
console.log("RESOURCE FIREWORK", JSON.stringify(firework));
const fireworkRows = firework.rows.filter((item) => item.name === "Exchange");
assert.equal(fireworkRows.length, 2, `event and firework are exchanges: ${JSON.stringify(firework.rows)}`);
assert.equal(
  fireworkRows.reduce((sum, item) => sum + item.points, 0),
  40,
  `2 exchange tables × 20: ${JSON.stringify(firework.rows)}`
);
assert.ok(
  !firework.rows.some((item) => item.name === "Events"),
  `firework is not an event: ${JSON.stringify(firework.rows)}`
);

await context.close();
console.log("resource rewards OK");
