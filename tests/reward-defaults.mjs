import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-defaults-"));
const entryId = "900301";

const pageHtml = `<!doctype html><html><head><title>Тестовая статья - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Неизвестная категория / Тестовая статья</div>
<main>
  <div class="detail-header-common-describe">Короткое описание статьи.</div>
  <div class="genshin-entry-child-page-module" id="20_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Имя: Тестовая статья. Регион: Тейват.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="23_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor">
      <img src="https://example.com/1.png" class="gallery-item">
      <img src="https://example.com/2.png" class="gallery-item">
      <img src="https://example.com/3.png" class="gallery-item">
    </div>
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
  name: "Тестовая статья",
  menu_name: "Неизвестная категория",
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  modules: [
    { id: "20", name: "Характеристики", components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }] },
    { id: "23", name: "Галерея", components: [{ component_id: "gallery_character", data: gallery }] }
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

assert.equal(points("Abstract"), 10, "Abstract по умолчанию = 10");
assert.equal(points("Характеристики"), 10, "Attributes по умолчанию = 10");
assert.equal(points("Галерея"), 30, "Галерея по умолчанию: 3 × 10");
assert.equal(number(result.totals[0]), 50, "оригинал: 10 + 10 + 30");
assert.equal(number(result.totals[1]), 50, "локализация: 10 + 10 + 30");
assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);

await context.close();
console.log("default rules OK");
