import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-namecard-"));
const entryId = "902501";

const relatedHtml = `
  <h3>Связанные предметы</h3>
  <table><tbody>
    <tr><td><custom-entry name="Жемчужный хор" epid="3001" amount="0"></custom-entry></td></tr>
    <tr><td><custom-entry name="Священный дух" epid="3002" amount="0"></custom-entry></td></tr>
    <tr><td><custom-entry name="Боевой пропуск" epid="3003" amount="0"></custom-entry></td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Боевой пропуск: Священный дух</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Именные карты / Боевой пропуск: Священный дух</div>
  <div class="detail-header-common-describe">Именная карта.</div>
  <div class="genshin-entry-child-page-module" id="10016_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Именная карта.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10017_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor"><img src="https://example.com/namecard.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10020_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${relatedHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Боевой пропуск: Священный дух",
  menu_name: "Именные карты",
  desc: "<p>Именная карта.</p>",
  version: "1",
  modules: [
    {
      id: "10016",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10017",
      name: "Галерея",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/namecard.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10020",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: relatedHtml }) }]
    }
  ]
};

const englishPage = {
  id: entryId,
  name: "Travel Notes: Sacred Spirit",
  menu_name: "Namecard",
  desc: "<p>Namecard.</p>",
  version: "1",
  modules: [
    { id: "10016", name: "Attributes", components: [] },
    { id: "10017", name: "Gallery", components: [] },
    { id: "10020", name: "Properties", components: [] }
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

console.log("NAMECARD", JSON.stringify(result));
const related = result.rows.find((row) => row.name === "Related Items");
assert.ok(related, `Related Items row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(related.qty, "1", `Related Items is one section, not per row: ${JSON.stringify(related)}`);
assert.equal(related.points, 20, `Related Items costs 20: ${JSON.stringify(related)}`);
assert.equal(related.loc, 10, `Related Items localization is 10: ${JSON.stringify(related)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("namecard rewards OK");
