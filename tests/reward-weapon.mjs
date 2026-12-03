import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-weapon-"));
const translatedEntry = "902001";
const importedEntry = "902002";

const englishMaterials = [
  { ep_id: 757, nickname: "Mora" },
  { ep_id: 11357, nickname: "Measured Pour of the Cellared Spiritual Nectar" },
  { ep_id: 11373, nickname: "Accreted Fragment" }
];
const russianMaterials = [
  { ep_id: 757, nickname: "Мора" },
  { ep_id: 11357, nickname: "Порция выдержанного духовного нектара" },
  { ep_id: 11373, nickname: "Наросший осколок" }
];

const materialCell = (materials) =>
  `<td>${materials
    .map(
      (item) =>
        `<custom-entry name="${item.nickname}" epid="${item.ep_id}" amount="1"></custom-entry>`
    )
    .join(" ")}</td>`;

const ascensionHtml = (materials) => `
  <table><tbody>
    <tr><td>Lv.</td><td>ATK before Ascension</td><td>Materials</td></tr>
    <tr><td>Lv. 20</td><td>110</td>${materialCell(materials)}</tr>
    <tr><td>Lv. 40</td><td>210</td>${materialCell(materials)}</tr>
  </tbody></table>`;

const recommendationsHtml = `
  <table><tbody>
    <tr><td>Character</td><td>Reason</td></tr>
    <tr><td><custom-entry name="Водяница" epid="1001" amount="0"></custom-entry></td><td>Увеличивает HP.</td></tr>
    <tr><td><custom-entry name="Кокоми" epid="1002" amount="0"></custom-entry></td><td>Увеличивает HP и лечение.</td></tr>
  </tbody></table>`;

const bannerHtml = `
  <h3>Молитва «Воплощение божества»</h3>
  <table><tbody>
    <tr><td>Молитва события</td></tr>
  </tbody></table>`;

const pageHtml = (entryId, materials) => `<!doctype html><html lang="ru"><head><title>Ода водоворота</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Weapons / Ода водоворота</div>
  <div class="detail-header-common-describe">Оружие.</div>
  <div class="genshin-entry-child-page-module" id="8_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Катализатор.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="9_ascension">
    <div class="entry-common-module-title">Возвысить</div>
    <div class="et-custom-editor">${ascensionHtml(materials)}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="39_customize">
    <div class="entry-common-module-title">Рекомендации по персонажам</div>
    <div class="et-custom-editor">${recommendationsHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10144_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${bannerHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10_story">
    <div class="entry-common-module-title">Описание</div>
    <div class="et-custom-editor">История оружия.</div>
  </div>
</main></body></html>`;

const ascensionComponent = (materials) =>
  JSON.stringify({
    list: [
      {
        key: "Lv. 20",
        combatList: [{ key: "", values: ["ATK", "110"] }],
        materials: [
          `$[${materials.map((item) => JSON.stringify(item)).join(",")}]$`
        ]
      }
    ]
  });

const apiPage = (entryId, materials) => ({
  id: entryId,
  name: "Ода водоворота",
  menu_name: "Оружие",
  desc: "<p>Оружие.</p>",
  version: "1",
  modules: [
    {
      id: "8",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "9",
      name: "Возвысить",
      components: [{ component_id: "ascension", data: ascensionComponent(materials) }]
    },
    {
      id: "39",
      name: "Рекомендации по персонажам",
      components: [{ component_id: "customize", data: JSON.stringify({ data: recommendationsHtml }) }]
    },
    {
      id: "10144",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: bannerHtml }) }]
    },
    {
      id: "10",
      name: "Описание",
      components: [{ component_id: "story", data: JSON.stringify({ list: [{ text: "История оружия." }] }) }]
    }
  ]
});

const englishPage = {
  id: "902001",
  name: "Hymn of the Maelstrom",
  menu_name: "Weapons",
  desc: "<p>Weapon.</p>",
  version: "1",
  modules: [
    {
      id: "9",
      name: "Ascend",
      components: [{ component_id: "ascension", data: ascensionComponent(englishMaterials) }]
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
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const url = new URL(route.request().url());
  const id = url.pathname.split("/").pop();
  const materials = id === importedEntry ? englishMaterials : russianMaterials;
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(id, materials)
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
  const lang = url.searchParams.get("lang") || "ru-ru";
  const requestedId = String(url.searchParams.get("entry_page_id") || "");
  let page;
  if (lang === "en-us") {
    page = englishPage;
  } else {
    page = apiPage(
      requestedId,
      requestedId === importedEntry ? englishMaterials : russianMaterials
    );
  }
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

async function readReward(entryId) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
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

const translated = await readReward(translatedEntry);
console.log("WEAPON TRANSLATED", JSON.stringify(translated));
const translatedAscend = translated.rows.find((row) => row.name === "Ascend");
assert.ok(translatedAscend, `Ascend row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(translatedAscend.points, 100, `translated Ascend must cost 100: ${JSON.stringify(translatedAscend)}`);
assert.equal(translatedAscend.loc, 70, `translated Ascend localization must be 70: ${JSON.stringify(translatedAscend)}`);

const recommended = translated.rows.find((row) => row.name === "Recommended Characters");
assert.ok(recommended, `Recommended Characters row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(recommended.qty, "2", `two recommended characters: ${JSON.stringify(recommended)}`);
assert.equal(recommended.points, 100, `2 characters × 50: ${JSON.stringify(recommended)}`);
assert.equal(recommended.loc, 80, `2 characters × 40 localization: ${JSON.stringify(recommended)}`);

const banners = translated.rows.find((row) => row.name === "Banners");
assert.ok(banners, `Banners row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(banners.qty, "1", `one banner table: ${JSON.stringify(banners)}`);
assert.equal(banners.points, 50, `one banner table costs 50: ${JSON.stringify(banners)}`);
assert.equal(banners.loc, 40, `one banner table localization is 40: ${JSON.stringify(banners)}`);

const description = translated.rows.find((row) => row.name === "Story (pushed)");
assert.ok(description, `Description row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(description.points, 60, `weapon Description costs 60: ${JSON.stringify(description)}`);
assert.equal(description.loc, 60, `weapon Description localization is 60: ${JSON.stringify(description)}`);

const imported = await readReward(importedEntry);
console.log("WEAPON IMPORTED", JSON.stringify(imported));
const importedAscend = imported.rows.find((row) => row.name === "Ascend");
assert.ok(importedAscend, `Imported Ascend row is missing: ${JSON.stringify(imported.rows)}`);
assert.equal(
  importedAscend.points,
  70,
  `an imported another-language Ascend table is paid as localization (70): ${JSON.stringify(importedAscend)}`
);
assert.equal(importedAscend.loc, 70, `imported Ascend localization is 70: ${JSON.stringify(importedAscend)}`);

await context.close();
console.log("weapon rewards OK");
