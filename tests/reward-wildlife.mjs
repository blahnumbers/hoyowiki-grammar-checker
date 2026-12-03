import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-wildlife-"));
const entryId = "903101";

const propertiesHtml = `
  <table><tbody><tr><td><h3>Получаемые ресурсы</h3></td></tr></tbody></table>
  <table><tbody><tr><td>
    <custom-entry name="Мясо птицы" epid="1001" amount="1"></custom-entry>
  </td></tr></tbody></table>
  <table><tbody><tr><td><h3>Анимация бездействия</h3></td></tr></tbody></table>
  <table><tbody><tr><td>
    <custom-image url="https://example.com/idle-1.gif"></custom-image>
    <custom-image url="https://example.com/idle-2.gif"></custom-image>
    <custom-image url="https://example.com/idle-3.gif"></custom-image>
  </td></tr></tbody></table>
  <table><tbody><tr><td><h3>Местоположение</h3></td></tr></tbody></table>
  <table><tbody><tr><td>Location map</td></tr></tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Карминовый веерохвостый голубь</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Дикие животные / Карминовый веерохвостый голубь</div>
  <div class="detail-header-common-describe">Дикое животное.</div>
  <div class="genshin-entry-child-page-module" id="19_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Птица.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="22_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor"><img src="https://example.com/bird.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="38_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${propertiesHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Карминовый веерохвостый голубь",
  menu_name: "Дикие животные",
  desc: "<p>Дикое животное.</p>",
  version: "1",
  modules: [
    {
      id: "19",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "22",
      name: "Галерея",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/bird.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "38",
      name: "Подробности",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: propertiesHtml }) }
      ]
    }
  ]
};

const englishPage = {
  id: entryId,
  name: "Crimson Fan-Tailed Pigeon",
  menu_name: "Wildlife",
  desc: "<p>Wildlife.</p>",
  version: "1",
  modules: [
    { id: "19", name: "Attributes", components: [] },
    { id: "22", name: "Gallery", components: [] },
    { id: "38", name: "Properties", components: [] }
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
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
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
  const page = lang === "en-us" ? englishPage : apiPage;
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

console.log("WILDLIFE", JSON.stringify(result));
const row = (name) => result.rows.find((item) => item.name === name);

assert.equal(row("Loot")?.points, 20, `Loot costs 20: ${JSON.stringify(result.rows)}`);
assert.equal(row("Loot")?.loc, 10, `Loot localization is 10: ${JSON.stringify(result.rows)}`);
assert.equal(row("Location")?.points, 20, `Location costs 20: ${JSON.stringify(result.rows)}`);
assert.equal(row("Location")?.loc, 20, `Location localization is 20: ${JSON.stringify(result.rows)}`);
assert.equal(row("Animations")?.qty, "3", `three gifs: ${JSON.stringify(result.rows)}`);
assert.equal(row("Animations")?.points, 30, `3 gifs × 10: ${JSON.stringify(result.rows)}`);
assert.equal(row("Animations")?.loc, 15, `3 gifs × 5 localization: ${JSON.stringify(result.rows)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("wildlife rewards OK");
