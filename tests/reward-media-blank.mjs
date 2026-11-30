import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-media-blank-"));
const entryId = "11163";

const entryHtml = (index) => `
  <table><tbody><tr>
    <td><img src="https://example.com/${index}.png"></td>
    <td>
      <h3>Media entry ${index}</h3>
      <p>3 августа 2026. Short description of the media entry number ${index}.</p>
      <a href="https://www.hoyolab.com/article/${index}">HoYoLab</a>
    </td>
  </tr></tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main>
  <div class="genshin-entry-child-page-module" id="96_customize">
    <div class="entry-common-module-title">Blank</div>
    <div class="et-custom-editor">${entryHtml(1)}${entryHtml(2)}</div>
  </div>
</main></body></html>`;

const apiPage = (name) => ({
  id: entryId,
  name: "Одетта",
  menu_name: "Галерея персонажей",
  desc: "",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "96",
      name,
      components: [
        { component_id: "customize", data: JSON.stringify({ data: `${entryHtml(1)}${entryHtml(2)}` }) }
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
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/11163**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/entry_page_v2")) {
    const lang = url.searchParams.get("lang") || "ru-ru";
    payload = {
      retcode: 0,
      message: "OK",
      data: { page: apiPage(lang.startsWith("en") ? "Media" : "Медиа") }
    };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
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
await page.waitForTimeout(2200);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return null;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.innerText)
  }));
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find(
    (module) => /^(Медиа|Media)$/i.test((module.querySelector(".hwgc-rw-mod-title")?.innerText || "").trim())
  );
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    card: card
      ? {
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
          points: number(card.querySelector(".hwgc-rw-points")?.innerText),
          loc: number(card.querySelector(".hwgc-rw-loc")?.innerText)
        }
      : null
  };
});

console.log("MEDIA BLANK", JSON.stringify(result));
assert.ok(result?.card, "модуль Blank/Медиа не распознан как Медиа");
assert.equal(result.card.points, 100, `2 медиа-блока должны стоить 100: ${result.card.points}`);
assert.equal(result.card.loc, 80, `локализация 2 блоков должна быть 80: ${result.card.loc}`);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("reward media blank OK");
