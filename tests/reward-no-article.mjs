import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-no-article-"));
const entryId = "901105";

const homeHtml = `<!doctype html><html lang="ru"><head><title>HoYoWiki</title></head>
<body><main class="genshin-entry-page"><h1>Добро пожаловать</h1></main></body></html>`;

const entryHtml = `<!doctype html><html lang="ru"><head><title>Тест</title></head>
<body><main class="genshin-entry-page">
  <div class="genshin-entry-child-page-module" id="20_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor"><p>Тестовая статья.</p></div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Тест",
  menu_name: "Архив NPC",
  desc: "",
  version: "1",
  filter_values: {},
  modules: []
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
await context.route("https://wiki.hoyolab.com/pc/genshin/home**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: homeHtml })
);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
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

async function openReward(url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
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
  await page.waitForTimeout(2000);
}

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const controls = root?.querySelector("[data-rw='controls']");
    const modes = root?.querySelector("[data-rw='modes']");
    return {
      summary: root?.querySelector("[data-rw='summary']")?.innerText || "",
      controlsHidden: controls ? controls.hidden : null,
      controlsDisplay: controls ? getComputedStyle(controls).display : null,
      modesHidden: modes ? modes.hidden : null,
      modesDisplay: modes ? getComputedStyle(modes).display : null,
      refreshHidden: root?.querySelector("[data-rw-action='refresh']") ? controls?.hidden : null,
      menuHidden: root?.querySelector("[data-rw='menu']")?.hidden ?? null,
      panelHidden: root?.querySelector(".hwgc-panel")?.hidden ?? null
    };
  });

await openReward("https://wiki.hoyolab.com/pc/genshin/home?lang=ru-ru");
const home = await read();
console.log("NO ARTICLE", JSON.stringify(home));
assert.match(home.summary, /Статья не открыта/, `нет сообщения «статья не открыта»: ${home.summary}`);
assert.equal(home.controlsHidden, true, "панель инструментов видна без статьи");
assert.equal(home.controlsDisplay, "none", "панель инструментов не скрыта без статьи");
assert.equal(home.modesHidden, true, "переключатель режимов виден без статьи");
assert.equal(home.modesDisplay, "none", "переключатель режимов не скрыт без статьи");
assert.equal(home.refreshHidden, true, "кнопка обновления видна без статьи");

// SPA navigation from the home page to an article must not close the panel.
await page.evaluate((id) => {
  history.pushState({}, "", `/pc/genshin/entry/${id}?lang=ru-ru`);
}, entryId);
await page.waitForTimeout(2400);
const spa = await read();
console.log("SPA NAVIGATION", JSON.stringify(spa));
assert.equal(spa.panelHidden, false, "панель закрылась при открытии статьи");
assert.equal(spa.controlsHidden, false, "панель инструментов не появилась после SPA-перехода");

await openReward(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const article = await read();
console.log("ARTICLE", JSON.stringify(article));
assert.equal(article.controlsHidden, false, "панель инструментов не появилась у статьи");
assert.notEqual(article.controlsDisplay, "none", "панель инструментов осталась скрытой у статьи");
assert.equal(article.modesHidden, false, "переключатель режимов не появился у статьи");
assert.notEqual(article.modesDisplay, "none", "переключатель режимов остался скрытым у статьи");
assert.equal(article.menuHidden, false, "выбор категории не появился у статьи");

assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("no article OK");
