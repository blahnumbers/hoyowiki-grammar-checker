import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-sentence-space-"));

const articleHtml = `<!doctype html><html lang="ru"><head><title>Line break test</title></head>
<body><main class="genshin-entry-page">
  <h1>Проверка переноса строки</h1>
  <p>Лунное колесо<br>«...Это прекрасный козырь, госпожа Нефер».</p>
  <p>Это тестовый текст с ашибкой, чтобы проверка точно показала результат.</p>
  <p>Ещё один обычный абзац для длины статьи. Здесь нет намеренных ошибок, кроме слова ашибкой выше.</p>
  <p>Первое предложение.Второе предложение без пробела после точки.</p>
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
    grammar: true,
    spelling: true,
    terms: false,
    language: "auto",
    onlyAuthorText: false,
    includeTables: true
  });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: articleHtml })
);

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/1?lang=ru-ru", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot,
  { timeout: 20000 }
);

await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root && root.querySelectorAll(".hwgc-issue").length);
  },
  { timeout: 60000 }
);
await page.waitForTimeout(700);

const cards = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return [...root.querySelectorAll(".hwgc-issue")].map((card) => ({
    rule: (card.querySelector(".hwgc-rule")?.textContent || "").trim(),
    message: (card.querySelector(".hwgc-msg")?.textContent || "").trim(),
    context: (card.querySelector(".hwgc-ctx")?.textContent || "").trim()
  }));
});
console.log(JSON.stringify(cards, null, 1));

const lineBreakCard = cards.find(
  (card) =>
    /^SENTENCE_WHITESPACE$/i.test(card.rule) &&
    /прекрасный козырь|Лунное колесо/i.test(`${card.context} ${card.message}`)
);
assert.equal(
  lineBreakCard,
  undefined,
  "не должно быть ошибки SENTENCE_WHITESPACE после переноса строки"
);
assert.ok(
  cards.some((card) => /ашибкой/i.test(card.context)),
  "проверка не показала контрольную орфографическую ошибку"
);
assert.ok(
  cards.some(
    (card) =>
      /^SENTENCE_WHITESPACE$/i.test(card.rule) &&
      /Второе предложение/i.test(`${card.context} ${card.message}`)
  ),
  "проверка должна по-прежнему находить пропущенный пробел внутри строки"
);

await context.close();
console.log("sentence whitespace OK");
