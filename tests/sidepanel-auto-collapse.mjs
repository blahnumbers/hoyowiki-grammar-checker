import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-sidepanel-collapse-"));
const entryId = "900908";

const wikiHtml = `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main><h1>Тестовая статья</h1><p>Текст статьи для проверки.</p></main></body></html>`;
const otherHtml = `<!doctype html><html><head><title>Другой сайт</title></head>
<body><h1>Not a wiki</h1><p>Обычная страница.</p></body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  desc: "<p>Текст статьи для проверки.</p>",
  version: "1",
  menu_name: "Книги",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Текст статьи для проверки.</p>" })
        }
      ]
    }
  ]
};

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1280, height: 900 },
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});
let worker = context.serviceWorkers()[0];
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: wikiHtml })
);
await context.route("https://example.com/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: otherHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
  })
);

const wiki = await context.newPage();
await wiki.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await wiki.waitForTimeout(1200);

const other = await context.newPage();
await other.goto("https://example.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
await other.waitForTimeout(1200);

await other.bringToFront();
await other.waitForTimeout(400);
const otherTabId = await worker.evaluate(async () => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ? tabs[0].id : null;
});

await wiki.bringToFront();
await wiki.waitForTimeout(400);
const wikiTabId = await worker.evaluate(async (id) => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] && (tabs[0].url || "").includes(`/entry/${id}`)
    ? tabs[0].id
    : null;
}, entryId);
const allTabs = await worker.evaluate(async () =>
  (await chrome.tabs.query({})).map((tab) => ({ id: tab.id, url: tab.url }))
);
console.log("TABS", JSON.stringify(allTabs));
assert.ok(
  wikiTabId && otherTabId && wikiTabId !== otherTabId,
  `не удалось найти вкладки теста: ${JSON.stringify(allTabs)}`
);

async function optionsFor(tabId) {
  return worker.evaluate(async (id) => {
    try {
      return await chrome.sidePanel.getOptions({ tabId: id });
    } catch (error) {
      return { error: String(error) };
    }
  }, tabId);
}

// Non-wiki tab: the panel must be disabled, so Chrome hides it on switching.
await worker.evaluate(async (id) => {
  await chrome.tabs.update(id, { active: true });
}, otherTabId);
await other.waitForTimeout(400);
const otherOptions = await optionsFor(otherTabId);
console.log("OTHER", JSON.stringify(otherOptions));
assert.equal(
  otherOptions.enabled,
  false,
  `панель должна отключаться на постороннем сайте: ${JSON.stringify(otherOptions)}`
);

// Back to the wiki tab: enabled again, so Chrome restores the panel and the
// article state kept by the content script.
await worker.evaluate(async (id) => {
  await chrome.tabs.update(id, { active: true });
}, wikiTabId);
await wiki.waitForTimeout(600);
const wikiOptions = await optionsFor(wikiTabId);
console.log("WIKI", JSON.stringify(wikiOptions));
assert.equal(
  wikiOptions.enabled,
  true,
  `панель должна включаться на HoYoWiki: ${JSON.stringify(wikiOptions)}`
);

// A panel can be opened globally on an unrelated tab (toolbar icon / older
// builds).  A later tab switch must still disable it there; the in-memory
// cache must not skip the re-apply.
await other.bringToFront();
await other.waitForTimeout(400);
await worker.evaluate(async (id) => {
  await chrome.sidePanel.setOptions({
    tabId: id,
    path: "sidepanel/sidepanel.html",
    enabled: true
  });
}, otherTabId);
await worker.evaluate(async (id) => {
  await chrome.tabs.update(id, { active: true });
}, otherTabId);
await other.waitForTimeout(300);
await worker.evaluate(async (id) => {
  await chrome.tabs.update(id, { active: true });
}, wikiTabId);
await wiki.waitForTimeout(300);
await worker.evaluate(async (id) => {
  await chrome.tabs.update(id, { active: true });
}, otherTabId);
await other.waitForTimeout(500);
const forcedOptions = await optionsFor(otherTabId);
console.log("FORCED", JSON.stringify(forcedOptions));
assert.equal(
  forcedOptions.enabled,
  false,
  `повторное открытие панели на постороннем сайте должно снова её отключать: ${JSON.stringify(forcedOptions)}`
);

// The panel content is still rendered from the preserved page state.
const panel = await wiki.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return {
    host: Boolean(root),
    reward: Boolean(root?.querySelector("[data-role='reward-view']"))
  };
});
console.log("PANEL", JSON.stringify(panel));
assert.ok(panel.host, "панель пропала со страницы статьи");

await context.close();
console.log("sidepanel auto collapse OK");
