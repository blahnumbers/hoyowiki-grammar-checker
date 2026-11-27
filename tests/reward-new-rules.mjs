import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-new-rules-"));

const loreHtml = `
<h1>Взаимоотношения с персонажами</h1>
<table><tbody>
  <tr><td><custom-entry name="Альфа" epid="1" amount="0"></custom-entry></td></tr>
  <tr><td>Альфа о Бете: первое взаимодействие.</td></tr>
</tbody></table>
<table><tbody>
  <tr><td><custom-entry name="Бета" epid="2" amount="0"></custom-entry></td></tr>
  <tr><td>Гамма о Дельте: второе взаимодействие.</td></tr>
</tbody></table>
<table><tbody>
  <tr><td><custom-entry name="Эпсилон" epid="3" amount="0"></custom-entry></td></tr>
  <tr><td>Эпсилон об Зете: третье взаимодействие.</td></tr>
</tbody></table>
<h3>История Тестовая 1</h3><p>Четвёртый блок.</p>
<h1>Задания Архонтов</h1>
<h3>Глава I</h3><p>Описание главы I.</p>
<h3>Глава II</h3><p>Описание главы II.</p>`;

const baseInfo = (name) =>
  JSON.stringify({ list: [{ key: "Имя:", value: [`<p>${name}</p>`], id: "baseInfo1" }] });
const gallery = (count, pic = "") =>
  JSON.stringify({
    pic,
    list: Array.from({ length: count }, (_, index) => ({
      key: `Изображение ${index + 1}`,
      img: `https://example.com/${index + 1}.png`,
      imgDesc: ""
    }))
  });
const story = (count) =>
  JSON.stringify({
    list: Array.from({ length: count }, (_, index) => ({
      title: `История ${index + 1}`,
      desc: "Текст истории."
    }))
  });
const voice = (count) =>
  JSON.stringify({
    list: Array.from({ length: count }, (_, index) => ({
      title: `Реплика ${index + 1}`,
      desc: "Текст реплики."
    }))
  });

const scenarios = {
  // Character Archive: card counts as a gallery image, Lore = Relationship + Quest Description.
  "6317": {
    html: `<!doctype html><html><body><main>
      <div class="detail-header-common-describe">Короткое описание.</div>
      <div class="genshin-entry-child-page-module" id="1_baseInfo">
        <div class="entry-common-module-title">Характеристики</div>
        <div class="et-custom-editor">Имя: Тест.</div>
      </div>
      <div class="genshin-entry-child-page-module" id="3_gallery_character">
        <div class="entry-common-module-title">Галерея</div>
        <div class="et-custom-editor">
          <img src="https://example.com/1.png"><img src="https://example.com/2.png">
        </div>
      </div>
      <div class="genshin-entry-child-page-module" id="35_customize">
        <div class="entry-common-module-title">Лор</div>
        <div class="et-custom-editor">${loreHtml}</div>
      </div>
    </main></body></html>`,
    page: {
      id: "6317",
      name: "Тестовый персонаж",
      menu_name: "Галерея персонажей",
      desc: "<p>Короткое описание.</p>",
      modules: [
        { id: "1", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo("Тест") }] },
        {
          id: "3",
          name: "Галерея",
          components: [{ component_id: "gallery_character", data: gallery(2, "https://example.com/card.png") }]
        },
        { id: "6", name: "Описание", components: [{ component_id: "story", data: story(1) }] },
        { id: "7", name: "Озвучивание", components: [{ component_id: "voice", data: voice(1) }] },
        {
          id: "35",
          name: "Лор",
          components: [{ component_id: "customize", data: JSON.stringify({ data: loreHtml }) }]
        }
      ]
    },
    expectedOriginal: 770,
    expectedLocalization: 690
  },
  // Firearm: Firearm Customization = 50 / 40.
  "13627": {
    html: `<!doctype html><html><body><main>
      <div class="detail-header-common-describe">Дробовик.</div>
      <div class="genshin-entry-child-page-module" id="10162_baseInfo">
        <div class="entry-common-module-title">Характеристики</div>
        <div class="et-custom-editor">Имя: Тест.</div>
      </div>
      <div class="genshin-entry-child-page-module" id="10163_gallery_character">
        <div class="entry-common-module-title">Галерея</div>
        <div class="et-custom-editor"><img src="https://example.com/1.png"></div>
      </div>
      <div class="genshin-entry-child-page-module" id="10164_customize">
        <div class="entry-common-module-title">Сборка оружия</div>
        <div class="et-custom-editor">Прицел. Усилитель. Циркулятор. Затвор.</div>
      </div>
    </main></body></html>`,
    page: {
      id: "13627",
      name: "Тестовый дробовик",
      menu_name: "Огнестрельное оружие",
      desc: "",
      modules: [
        { id: "10162", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo("Тест") }] },
        {
          id: "10163",
          name: "Галерея",
          components: [{ component_id: "gallery_character", data: gallery(1) }]
        },
        {
          id: "10164",
          name: "Сборка оружия",
          components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Сборка.</p>" }) }]
        }
      ]
    },
    expectedOriginal: 80,
    expectedLocalization: 70
  },
  // Weapon: Ascend with reused content moves to localization.
  "13625": {
    html: `<!doctype html><html><body><main>
      <div class="detail-header-common-describe">Оружие.</div>
      <div class="genshin-entry-child-page-module" id="8_baseInfo">
        <div class="entry-common-module-title">Характеристики</div>
        <div class="et-custom-editor">Имя: Тест.</div>
      </div>
      <div class="genshin-entry-child-page-module" id="9_ascension">
        <div class="entry-common-module-title">Возвысить</div>
        <div class="et-custom-editor">Уровень 1 — 90.</div>
      </div>
      <div class="genshin-entry-child-page-module" id="66_gallery_character">
        <div class="entry-common-module-title">Галерея</div>
        <div class="et-custom-editor"><img src="https://example.com/1.png"></div>
      </div>
      <div class="genshin-entry-child-page-module" id="10_story">
        <div class="entry-common-module-title">Описание</div>
        <div class="et-custom-editor">История оружия.</div>
      </div>
    </main></body></html>`,
    page: {
      id: "13625",
      name: "Тестовое оружие",
      menu_name: "Оружие",
      desc: "",
      modules: [
        { id: "8", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo("Тест") }] },
        {
          id: "9",
          name: "Возвысить",
          components: [{ component_id: "ascension", data: JSON.stringify({ list: [] }) }]
        },
        {
          id: "10",
          name: "Описание",
          components: [{ component_id: "story", data: story(1) }]
        },
        {
          id: "66",
          name: "Галерея",
          components: [{ component_id: "gallery_character", data: gallery(1) }]
        }
      ]
    },
    expectedOriginal: 190,
    expectedLocalization: 160
  }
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

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const id = new URL(route.request().url()).pathname.match(/\/entry\/(\d+)/)?.[1];
  const scenario = scenarios[id];
  if (!scenario) return route.fulfill({ status: 404, body: "not found" });
  return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: scenario.html });
});
await context.route(
  "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**",
  (route) => {
    const id = new URL(route.request().url()).searchParams.get("entry_page_id");
    const scenario = scenarios[id];
    if (!scenario) return route.fulfill({ status: 404, body: "not found" });
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { page: scenario.page } })
    });
  }
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function openReward(id) {
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${id}?lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open']")?.click();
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
  await page.waitForTimeout(1200);
}

async function totals() {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return [...root.querySelectorAll(".hwgc-rw-total")].map((item) => item.innerText);
  });
}

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

for (const [id, scenario] of Object.entries(scenarios)) {
  await openReward(id);
  const values = await totals();
  assert.equal(number(values[0]), scenario.expectedOriginal, `${id}: оригинал`);
  assert.equal(number(values[1]), scenario.expectedLocalization, `${id}: локализация`);
}

// Ascend reuse and staff notice toggles on the weapon page.
await openReward("13625");
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find(
    (item) => item.querySelector(".hwgc-rw-mod-title")?.innerText === "Возвысить"
  );
  card?.querySelector("input[data-rw-kind='ascend-reuse']")?.click();
});
await page.waitForTimeout(300);
let values = await totals();
assert.equal(number(values[0]), 160, "Ascend с другого языка должен стать локализацией");

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find(
    (item) => item.querySelector(".hwgc-rw-mod-title")?.innerText === "Характеристики"
  );
  card?.querySelector("input[data-rw-kind='staff-zero']")?.click();
});
await page.waitForTimeout(300);
values = await totals();
assert.equal(number(values[0]), 150, "контент из уведомления должен обнуляться");

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("new rules OK");
