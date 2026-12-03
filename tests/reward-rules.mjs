import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-rules-"));
const entryId = "9341"; // Alia is present in the Lore check list (900).

const baseInfo = JSON.stringify({
  list: [
    { key: "Имя:", value: ["<p>Тестовая Алия</p>"], id: "baseInfo1" },
    { key: "Регион:", value: ["<p>Нод-Край</p>"], id: "baseInfo2" }
  ]
});
const gallery = JSON.stringify({
  list: [{ key: "Алия", img: "https://example.com/a.png", imgDesc: "" }]
});
const mentionsHtml = `
<table><tbody>
  <tr><td><custom-entry name="Первый" epid="1" amount="0"></custom-entry></td></tr>
  <tr><td>Первое упоминание.</td></tr>
  <tr><td>Второе упоминание.</td></tr>
</tbody></table>
<table><tbody>
  <tr><td><custom-entry name="Второй" epid="2" amount="0"></custom-entry> Третье упоминание.</td></tr>
</tbody></table>`;
const customHtml = `
<h3>Связи</h3>
<table><tbody>
  <tr><td>Связь 1</td></tr>
  <tr><td>Связь 2</td></tr>
  <tr><td>Связь 3</td></tr>
</tbody></table>
<h3>Связанные предметы</h3>
<table><tbody><tr><td>Предмет 1</td></tr></tbody></table>`;

const pageHtml = `<!doctype html><html><head><title>Тестовая Алия - Genshin Impact - HoYoWiki</title></head>
<body>
<main>
  <div class="detail-header-common-describe">Короткое описание статьи.</div>
  <div class="genshin-entry-child-page-module" id="20_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Имя: Тестовая Алия. Регион: Нод-Край.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="23_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor"><img src="https://example.com/a.png" class="d-gallery-img"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="36_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${customHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="68_customize">
    <div class="entry-common-module-title">Лор</div>
    <div class="et-custom-editor">Текст лора.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="93_customize">
    <div class="entry-common-module-title">Упоминания</div>
    <div class="et-custom-editor">${mentionsHtml}</div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая Алия",
  menu_name: "Архив NPC",
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  modules: [
    {
      id: "20",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: baseInfo }]
    },
    {
      id: "23",
      name: "Галерея",
      components: [{ component_id: "gallery_character", data: gallery }]
    },
    {
      id: "25",
      name: "Дополнительно",
      components: [
        {
          component_id: "textual_research",
          data: JSON.stringify({
            list: [
              { title: "Письмо I", desc: "<p>Текст 1</p>", audios: [] },
              { title: "Письмо II", desc: "<p>Текст 2</p>", audios: [] }
            ]
          })
        }
      ]
    },
    {
      id: "36",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: customHtml }) }]
    },
    {
      id: "68",
      name: "Лор",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<h1>Лор</h1><p>Текст лора.</p>" })
        }
      ]
    },
    {
      id: "93",
      name: "Упоминания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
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
  return { totals, modules, note: root.querySelector("[data-rw='note-text']")?.textContent || "" };
});

console.log(JSON.stringify(result, null, 2));

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
assert.equal(number(result.totals[0]), 1220, "оригинал должен быть 1220");
assert.equal(number(result.totals[1]), 230, "локализация должна быть 230 (лор-локализация считается по словам английской статьи)");
assert.ok(result.note.includes("нельзя суммировать"), "нет пояснения о взаимоисключающих итогах");

for (const module of result.modules) {
  for (const row of module.rows) {
    const points = number(row.points);
    const loc = number(row.loc);
    assert.ok(
      loc <= points,
      `локализация (${loc}) больше оригинала (${points}) в строке «${row.name}» модуля «${module.title}»`
    );
  }
}

const mentions = result.modules.find((module) => module.title === "Упоминания");
assert.equal(mentions?.rows[0]?.qty, "3", "упоминания: 3 строки без строк-ссылок");
assert.equal(number(mentions?.rows[0]?.points), 120, "упоминания: 3 × 40");

const additional = result.modules.find((module) => module.title === "Additional Information");
assert.equal(additional?.rows[0]?.qty, "2", "дополнительно: 2 записи");
assert.equal(number(additional?.rows[0]?.points), 60, "дополнительно: 2 × 30");

const loreRow = result.modules
  .flatMap((module) => module.rows)
  .find((row) => /Лор \(чек-лист\)|Lore \(check list\)/i.test(row.name));
assert.equal(number(loreRow?.points), 900, "лор: 900 из чек-листа");

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("rules OK");
