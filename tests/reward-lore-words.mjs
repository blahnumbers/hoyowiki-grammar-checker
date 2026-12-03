import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-lore-words-"));
const entryId = "901109";

const ruWords = Array.from({ length: 100 }, (_, index) => `слово${index + 1}`).join(" ");
const enWords = Array.from({ length: 50 }, (_, index) => `word${index + 1}`).join(" ");
const ruHtml = `<h1>Лор</h1><p>${ruWords}</p>`;
const enHtml = `<h1>Lore</h1><p>${enWords}</p>`;

const pageHtml = (lang) => `<!doctype html><html lang="${lang}"><head><title>Лор-тест</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Архив NPC / Лор-тест</div>
  <div class="genshin-entry-child-page-module" id="68_customize">
    <div class="entry-common-module-title">${lang === "en-us" ? "Lore" : "Лор"}</div>
    <div class="et-custom-editor">${lang === "en-us" ? enHtml : ruHtml}</div>
  </div>
</main></body></html>`;

const apiPage = (lang) => ({
  id: entryId,
  name: "Лор-тест",
  menu_name: "Архив NPC",
  desc: "",
  version: "1",
  icon_url: "https://act-upload.hoyoverse.com/event-ugc-hoyowiki/2026/01/01/237301566/icon.png",
  modules: [
    {
      id: "68",
      name: lang === "en-us" ? "Lore" : "Лор",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: lang === "en-us" ? enHtml : ruHtml })
        }
      ]
    }
  ]
});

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
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) => {
  const lang = new URL(route.request().url()).searchParams.get("lang") || "ru-ru";
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(lang)
  });
});
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith("/entry_page_v2")) {
    const lang = url.searchParams.get("lang") || "ru-ru";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage(lang) } })
    });
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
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

const readReward = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });

const result = await readReward();

console.log("LORE WORDS RU", JSON.stringify(result));
assert.equal(result.original, 80, `100 words × 0.8 = 80: ${JSON.stringify(result)}`);
assert.equal(
  result.localization,
  60,
  `localization is 70% of the original 80: ${JSON.stringify(result)}`
);
assert.ok(
  result.rows.some((row) => row.points === 80 && row.loc === 60),
  `Lore word row missing: ${JSON.stringify(result.rows)}`
);

// The same author on an English article: English words are paid at 0.65.
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=en-us`, {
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
const english = await readReward();
console.log("LORE WORDS EN", JSON.stringify(english));
assert.equal(
  english.original,
  30,
  `50 words × 0.65 = 32.5 → 30: ${JSON.stringify(english)}`
);
assert.equal(
  english.localization,
  20,
  `50 words × 0.65 × 0.7 = 22.75 → 20: ${JSON.stringify(english)}`
);
assert.ok(
  english.rows.some((row) => row.points === 30 && row.loc === 20),
  `English lore word row missing: ${JSON.stringify(english.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("lore words OK");
