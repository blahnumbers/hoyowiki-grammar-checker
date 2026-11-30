import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-text-merge-"));

const entryHtml = `<!doctype html><html lang="ru"><head><title>Тест</title></head>
<body><main class="genshin-entry-page">
  <h1>Одетта</h1>
  <p>Оружие з<span style="color: rgba(255, 255, 255, 0.45)">начительно увеличивает силу атаки после активации элементального навыка.</span></p>
  <p>В тексте есть ашибка, которую проверка должна найти.</p>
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
await worker.evaluate(async () => {
  await chrome.storage.sync.set({
    autoCheck: false,
    grammar: false,
    spelling: true,
    terms: false,
    language: "ru"
  });
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9040**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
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
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/9040?lang=ru-ru", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='check']")?.click();
});
await page.waitForFunction(
  () =>
    (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length ||
      0) > 0,
  { timeout: 30000 }
);

const issues = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return [];
  return [...root.querySelectorAll(".hwgc-issue")].map((issue) => issue.innerText);
});
console.log("ISSUES", JSON.stringify(issues).slice(0, 1200));
assert.ok(
  issues.every((text) => !/начительно/i.test(text)),
  `слово «значительно» разрезано на границе узлов: ${issues.join(" | ")}`
);
assert.ok(
  issues.some((text) => /ашибка/i.test(text)),
  `проверка не запустилась или не нашла контрольную ошибку: ${issues.join(" | ")}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("text node merge OK");
