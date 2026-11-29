import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-sidepanel-"));

const articleHtml = `<!doctype html><html lang="en"><head><title>Side panel test</title></head>
<body><main class="genshin-entry-page">
  <h1>Test article</h1>
  <p>I recieve a letter from a friend and I beleive it is important.</p>
  <p>The quick brown fox jumps over the lazy dog near the river bank.</p>
  <p>Another sentence with recieve and beleive to make the article longer than two hundred characters.</p>
  <p>This sentence is written correctly and should not produce any issue at all.</p>
</main></body></html>`;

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
const extensionId = worker.url().split("/")[2];
const panelBehavior = await worker.evaluate(() => chrome.sidePanel.getPanelBehavior());
assert.equal(
  panelBehavior.openPanelOnActionClick,
  true,
  "иконка расширения должна открывать боковую панель"
);
await worker.evaluate(async () => {
  await chrome.storage.sync.set({
    autoCheck: false,
    grammar: false,
    spelling: true,
    terms: false,
    language: "auto"
  });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: articleHtml
  })
);

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/1?lang=en-us", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot,
  { timeout: 20000 }
);

const panel = await context.newPage();
panel.on("pageerror", (error) => console.log("SIDEPANEL ERROR", error.message));
await panel.goto(`chrome-extension://${extensionId}/sidepanel/sidepanel.html`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await panel.waitForFunction(
  () => document.querySelector("#side-root")?.shadowRoot?.querySelector(".hwgc-panel"),
  { timeout: 20000 }
);
await panel.waitForTimeout(500);

const initial = await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  const panel = shadow.querySelector(".hwgc-panel");
  const style = panel ? getComputedStyle(panel) : null;
  return {
    title: document.title,
    titleText: shadow.querySelector(".hwgc-title")?.innerText || "",
    hasLogo: Boolean(shadow.querySelector(".hwgc-brand-logo")),
    hasPopout: Boolean(shadow.querySelector(".side-popout")),
    popoutTitle: shadow.querySelector(".side-popout")?.title || "",
    views: [...shadow.querySelectorAll(".hwgc-view")].map((item) => item.innerText),
    position: style ? style.position : "",
    width: style ? parseFloat(style.width) : 0
  };
});
await panel.screenshot({ path: path.resolve(__dirname, "sidepanel.png") });
console.log("INITIAL", JSON.stringify(initial));
assert.ok(/HoYoWiki Reward/i.test(initial.title), `неверный заголовок: ${initial.title}`);
assert.ok(initial.hasLogo, "в заголовке нет логотипа HoYoWiki");
assert.ok(initial.hasPopout, "в боковой панели нет кнопки «открыть как окно»");
assert.equal(
  initial.popoutTitle,
  "Open as a window",
  `на английской статье подсказка кнопки должна быть английской: ${initial.popoutTitle}`
);
assert.ok(/Reward|Награда/i.test(initial.titleText), `неверный текст вкладки: ${initial.titleText}`);
assert.ok(initial.views.length >= 2, "в боковой панели нет вкладок");
assert.equal(initial.views[0], "Reward", "кнопка награды должна быть первой");
assert.equal(initial.views[1], "Check", "кнопка проверки должна быть второй");
assert.equal(initial.position, "static", "стили панели не применились внутри боковой панели");
assert.ok(initial.width > 300, "панель не растянулась на ширину боковой панели");

await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  shadow.querySelector("[data-action='check']")?.click();
});
await panel.waitForFunction(
  () =>
    (document.querySelector("#side-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length ||
      0) > 0,
  { timeout: 30000 }
);

const checked = await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  return {
    issues: [...shadow.querySelectorAll(".hwgc-issue")].map((item) => item.innerText),
    status: shadow.querySelector("[data-role='status']")?.innerText || ""
  };
});
console.log("CHECKED", JSON.stringify({ count: checked.issues.length, status: checked.status }));
assert.ok(checked.issues.length > 0, "в боковой панели нет результатов проверки");
assert.ok(
  checked.issues.some((text) => /recieve|beleive/i.test(text)),
  "боковая панель не показала орфографические ошибки"
);

await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  shadow.querySelector(".hwgc-issue")?.click();
});
await page.waitForTimeout(700);
const highlights = await page.evaluate(() => ({
  keys: CSS && CSS.highlights ? [...CSS.highlights.keys()] : [],
  panelHidden: document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-panel")
    ?.hidden
}));
console.log("HIGHLIGHTS", JSON.stringify(highlights));
assert.ok(
  highlights.keys.some((key) => /^hwgc-(active|error|warning|info)$/.test(key)),
  "клик по ошибке в боковой панели не подсветил текст на странице"
);
assert.equal(
  highlights.panelHidden,
  true,
  "при открытой боковой панели плавающая панель не должна появляться"
);

// The small ⧉ button turns the docked panel into the in-page window.
await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  shadow.querySelector(".side-popout")?.click();
});
await page.waitForFunction(
  () =>
    document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-panel")?.hidden ===
    false,
  { timeout: 8000 }
);
const popout = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const fab = root?.querySelector(".hwgc-fab");
  return {
    panelHidden: root?.querySelector(".hwgc-panel")?.hidden,
    fabImage: fab?.querySelector("img")?.getAttribute("src") || ""
  };
});
console.log("POPOUT", JSON.stringify(popout));
assert.equal(popout.panelHidden, false, "кнопка ⧉ не открыла плавающее окно");
assert.ok(
  /icons\/icon128\.png$/.test(popout.fabImage),
  `кнопка-галочка должна быть картинкой: ${popout.fabImage}`
);

await context.close();
console.log("side panel OK");
