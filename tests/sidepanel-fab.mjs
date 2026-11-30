import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-sidepanel-fab-"));
const entryId = "900707";

const pageHtml = `<!doctype html><html><head><title>Тест - Genshin Impact - HoYoWiki</title></head>
<body><main><h1>Тестовая статья</h1><p>Текст статьи для проверки.</p></main></body></html>`;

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
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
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
await page.waitForTimeout(1500);
const fresh = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const fab = root?.querySelector(".hwgc-fab");
  return fab ? fab.hidden : null;
});
console.log("FRESH FAB", JSON.stringify({ hidden: fresh }));
assert.equal(fresh, false, "кнопка открытия должна быть видна сразу на новой странице");

const tabId = await worker.evaluate(async (id) => {
  const tabs = await chrome.tabs.query({});
  const tab = tabs.find((item) => (item.url || "").includes(`/entry/${id}`));
  return tab ? tab.id : null;
}, entryId);

const response = await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "SIDE_RENDER", view: "reward" }),
  tabId
);
assert.ok(response && response.ok, "SIDE_RENDER не отрисовал панель");

const state = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const panel = root?.querySelector(".hwgc-panel");
  const fab = root?.querySelector(".hwgc-fab");
  return {
    panelHidden: panel ? panel.hidden : null,
    fabHidden: fab ? fab.hidden : null
  };
});
console.log("STATE", JSON.stringify(state));
assert.equal(state.panelHidden, true, "плавающая панель должна быть скрыта при боковой панели");
assert.equal(state.fabHidden, true, "кнопка-галочка должна быть скрыта при открытой боковой панели");

// A check request (shortcut) must not open the in-page window while the side
// panel is showing the same UI.
await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "RUN_CHECK", openPanel: true }),
  tabId
);
await page.waitForTimeout(600);
const afterRun = await page.evaluate(() => {
  const panel = document
    .querySelector("#hwgc-root")
    ?.shadowRoot?.querySelector(".hwgc-panel");
  return panel ? panel.hidden : null;
});
console.log("AFTER RUN", JSON.stringify({ panelHidden: afterRun }));
assert.equal(
  afterRun,
  true,
  "плавающее окно открылось само при открытой боковой панели"
);

// The popout button must live in the panel header next to the close button,
// not float over the browser title bar.
const sidepanelSource = fs.readFileSync(
  new URL("../extension/sidepanel/sidepanel.js", import.meta.url),
  "utf8"
);
assert.ok(
  /head\.insertBefore\(button, close\)/.test(sidepanelSource),
  "кнопка «открыть как окно» не вставляется в шапку панели рядом с закрытием"
);
assert.ok(
  !/\.side-popout\s*\{[^}]*position:\s*fixed/s.test(sidepanelSource),
  "кнопка «открыть как окно» всё ещё позиционируется поверх заголовка"
);

// "Open as a window" must keep the floating window open even when the closing
// side panel sends one more refresh.
await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "SIDE_POPOUT" }),
  tabId
);
await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "SIDE_RENDER", view: "reward" }),
  tabId
);
await page.waitForTimeout(700);
const popped = await page.evaluate(() => {
  const panel = document
    .querySelector("#hwgc-root")
    ?.shadowRoot?.querySelector(".hwgc-panel");
  return panel ? panel.hidden : null;
});
console.log("POPPED", JSON.stringify({ panelHidden: popped }));
assert.equal(
  popped,
  false,
  "окно закрылось само после открытия из боковой панели"
);

// Closing the floating window and the side panel brings the small button back.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector(".hwgc-panel [data-action='close']")?.click();
});
await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "SIDE_HIDDEN" }),
  tabId
);
await page.waitForTimeout(300);
const restored = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const fab = root?.querySelector(".hwgc-fab");
  return fab ? fab.hidden : null;
});
console.log("RESTORED FAB", JSON.stringify({ hidden: restored }));
assert.equal(restored, false, "кнопка открытия не вернулась после закрытия панели");

// The docked side panel mirrors the page panel.  A live site-score warning
// must reach the mirror, otherwise the moderator never sees it.
await page.evaluate(() => {
  const holder = document.createElement("div");
  holder.innerHTML = `
    <div class="ed-scores-pop">
      <div class="ed-scores-pop-bottom">
        <div class="auditResult_apODm">
          <div class="left_llqvP selfScore_xb5Mk"><span>Самооценка редактора</span> <span class="score_ybN6A">500</span></div>
          <div class="right_lLzde">
            <div class="auditScore_cHC4"><span>Оценка повторной проверки</span> <span class="score_ybN6A">500</span></div>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(holder.firstElementChild);
});
await page.waitForTimeout(1500);
const mirrored = await worker.evaluate(
  async (id) => chrome.tabs.sendMessage(id, { type: "SIDE_RENDER", view: "reward" }),
  tabId
);
assert.ok(mirrored && mirrored.ok, "SIDE_RENDER не отрисовал панель повторно");
assert.match(
  mirrored.html || "",
  /выше ожидаемой/,
  "в зеркале боковой панели нет предупреждения о завышенной награде"
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("sidepanel fab hidden OK");
