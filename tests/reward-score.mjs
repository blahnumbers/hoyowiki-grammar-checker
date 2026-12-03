import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-score-"));
const entryId = "902801";

const shopHtml = `
  <h3>Покупка в</h3>
  <table><tbody>
    <tr><td>Товар</td><td>Стоимость</td></tr>
    <tr><td>Загадочная белая звезда</td><td>600 Монеты репертуара</td></tr>
  </tbody></table>
  <table><tbody>
    <tr><td>Товар</td><td>Стоимость</td></tr>
    <tr><td>Другая тема</td><td>600 Монеты репертуара</td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Загадочная белая звезда</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Тема партитуры / Загадочная белая звезда</div>
  <div class="detail-header-common-describe">Тема партитуры.</div>
  <div class="genshin-entry-child-page-module" id="10148_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тема партитуры.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10149_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor"><img src="https://example.com/score.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10150_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${shopHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Загадочная белая звезда",
  menu_name: "Тема партитуры",
  desc: "<p>Тема партитуры.</p>",
  version: "1",
  modules: [
    {
      id: "10148",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10149",
      name: "Галерея",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/score.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10150",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: shopHtml }) }]
    }
  ]
};

const englishPage = {
  id: entryId,
  name: "Mysterious White Star",
  menu_name: "Score Theme",
  desc: "<p>Score Theme.</p>",
  version: "1",
  modules: [
    { id: "10148", name: "Attributes", components: [] },
    { id: "10149", name: "Gallery", components: [] },
    { id: "10150", name: "Properties", components: [] }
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

console.log("SCORE", JSON.stringify(result));
const shop = result.rows.find((row) => row.name === "Shop");
assert.ok(shop, `Shop row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(shop.qty, "1", `Score Theme purchase is one block, not per table: ${JSON.stringify(shop)}`);
assert.equal(shop.points, 20, `Score Theme purchase costs 20: ${JSON.stringify(shop)}`);
assert.equal(shop.loc, 10, `Score Theme purchase localization is 10: ${JSON.stringify(shop)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("score theme rewards OK");
