import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-reward-"));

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

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/1?lang=en-us", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => document.body.innerText.includes("Qiqi"), { timeout: 45000 });

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod"),
  { timeout: 30000 }
);
await page.waitForTimeout(900);

async function read() {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const modules = [...root.querySelectorAll(".hwgc-rw-mod")];
    const totals = [...root.querySelectorAll(".hwgc-rw-total")];
    return {
      title: root.querySelector("[data-rw='sub']")?.innerText || "",
      total: totals[0]?.innerText || "",
      localization: totals[1]?.innerText || "",
      note: root.querySelector("[data-rw='note-text']")?.textContent || "",
      banner: root.querySelector(".hwgc-rw-banner")?.innerText || "",
      modules: modules.length,
      rows: modules.reduce((sum, card) => sum + card.querySelectorAll(".hwgc-rw-rule").length, 0)
    };
  });
}

function totalNumber(text) {
  const match = text.replace(/\u00a0/g, " ").match(/([\d ]+)(?:–([\d ]+))?/);
  assert.ok(match, `не удалось разобрать итог: ${text}`);
  const min = Number(match[1].replace(/\s/g, ""));
  const max = match[2] ? Number(match[2].replace(/\s/g, "")) : min;
  return { min, max };
}

const first = await read();
assert.ok(first.modules >= 7, `ожидалось не меньше 7 модулей, получено ${first.modules}`);
assert.ok(first.rows >= 7, `ожидалось не меньше 7 строк правил, получено ${first.rows}`);
assert.ok(first.title.includes("Character Archive"), `категория не определена: ${first.title}`);
const firstTotal = totalNumber(first.total);
assert.ok(firstTotal.min > 0, "первичная оценка должна быть больше нуля");

await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-mode='add']").click();
});
await page.waitForTimeout(300);
const add = await read();
const addTotal = totalNumber(add.total);
assert.ok(
  addTotal.max >= firstTotal.max,
  `добавление контента (${add.total}) не должно быть меньше первичного (${first.total})`
);

await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-mode='error']").click();
});
await page.waitForTimeout(300);
const error = await read();
assert.ok(totalNumber(error.total).min > 0, "исправление ошибок должно быть больше нуля");

await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-mode='unpublished']").click();
});
await page.waitForTimeout(300);
const unpublished = await read();
assert.ok(
  totalNumber(unpublished.total).min > totalNumber(error.total).min,
  "неопубликованный контент должен быть выше исправлений"
);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  root.querySelector("[data-rw-mode='first']").click();
});
await page.waitForTimeout(300);
const localized = await read();
assert.ok(
  totalNumber(localized.localization).min > 0,
  "локализационная награда должна считаться отдельно"
);
assert.ok(
  localized.note.includes("нельзя суммировать") ||
    localized.note.includes("не сумма") ||
    localized.note.includes("mutually exclusive"),
  `нет пояснения о взаимоисключающих вариантах: ${localized.note}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);

await page.screenshot({ path: path.resolve(__dirname, "reward-panel.png") });
await context.close();

console.log("reward OK", {
  modules: first.modules,
  rules: first.rows,
  first: first.total,
  add: add.total,
  error: error.total,
  unpublished: unpublished.total,
  localized: localized.total
});
