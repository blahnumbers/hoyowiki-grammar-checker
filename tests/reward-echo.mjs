import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-echo-"));
const entryId = "902601";

const challengeHtml = `
  <h3>Открытие испытания</h3>
  <table><tbody>
    <tr><td>Стоимость</td><td>Условия</td></tr>
    <tr><td>2 Ключ эха</td><td>Уровень персонажа не ниже 90</td></tr>
  </tbody></table>
  <h3>Цели испытания</h3>
  <table><tbody>
    <tr><td>Фаза</td><td>Цели</td></tr>
    <tr><td>I</td><td>Одолейте всех противников</td></tr>
    <tr><td>II</td><td>Одолейте всех противников</td></tr>
  </tbody></table>
  <h3>Особые правила</h3>
  <p>У противников повышено сопротивление.</p>`;

const titleTable = `
  <table><tbody>
    <tr><td><h3>Анонс</h3></td></tr>
  </tbody></table>`;

const mediaTable = `
  <table><tbody>
    <tr><td>
      <custom-image url="https://example.com/echo.png"></custom-image>
      <p>December 23, 2024 — demonstration of the new Echo effects.</p>
      <a href="https://example.com/echo-article">Read more</a>
    </td></tr>
  </tbody></table>`;

const mediaHtml = `${titleTable}${mediaTable}`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Эхо: Багряные листья</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Эхо / Эхо: Багряные листья</div>
  <div class="detail-header-common-describe">Эхо.</div>
  <div class="genshin-entry-child-page-module" id="10023_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Эхо.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10024_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor"><img src="https://example.com/echo-gallery.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10027_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${challengeHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10029_customize">
    <div class="entry-common-module-title">Медиа</div>
    <div class="et-custom-editor">${mediaHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Эхо: Багряные листья",
  menu_name: "Эхо",
  desc: "<p>Эхо.</p>",
  version: "1",
  modules: [
    {
      id: "10023",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10024",
      name: "Галерея",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/echo-gallery.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10027",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: challengeHtml }) }]
    },
    {
      id: "10029",
      name: "Медиа",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mediaHtml }) }]
    }
  ]
};

const englishPage = {
  id: entryId,
  name: "Echo: Scarlet Leaves",
  menu_name: "Echo",
  desc: "<p>Echo.</p>",
  version: "1",
  modules: [
    { id: "10023", name: "Attributes", components: [] },
    { id: "10024", name: "Gallery", components: [] },
    { id: "10027", name: "Challenge Information", components: [] },
    { id: "10029", name: "Media", components: [] }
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

console.log("ECHO", JSON.stringify(result));
const challenge = result.rows.find((row) => row.name === "Challenge Information");
assert.ok(challenge, `Challenge Information row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(
  challenge.qty,
  "1",
  `opening + goals + special rules are one challenge: ${JSON.stringify(challenge)}`
);
assert.equal(challenge.points, 50, `Challenge costs 50: ${JSON.stringify(challenge)}`);
assert.equal(challenge.loc, 50, `Challenge localization is 50: ${JSON.stringify(challenge)}`);

const media = result.rows.find((row) => row.name === "Media");
assert.ok(media, `Media row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(media.qty, "1", `one rich media table, the title table is ignored: ${JSON.stringify(media)}`);
assert.equal(media.points, 50, `one media table costs 50: ${JSON.stringify(media)}`);
assert.equal(media.loc, 40, `one media table localization is 40: ${JSON.stringify(media)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("echo rewards OK");
