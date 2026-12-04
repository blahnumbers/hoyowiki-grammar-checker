import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { context, worker } = await launchExtension({
  name: "reward",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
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
  root?.querySelector("[data-action='open-floating']")?.click();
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
    const totalRange = (node) => ({
      min: Number(node?.getAttribute("data-rw-min")) || 0,
      max: Number(node?.getAttribute("data-rw-max")) || 0
    });
    return {
      title: root.querySelector("[data-rw='sub']")?.innerText || "",
      total: totalRange(totals[0]),
      localization: totalRange(totals[1]),
      note: root.querySelector("[data-rw='note-text']")?.textContent || "",
      banner: root.querySelector(".hwgc-rw-banner")?.innerText || "",
      modules: modules.length,
      rows: modules.reduce((sum, card) => sum + card.querySelectorAll(".hwgc-rw-rule").length, 0)
    };
  });
}

const first = await read();
assert.ok(first.modules >= 7, `ожидалось не меньше 7 модулей, получено ${first.modules}`);
assert.ok(first.rows >= 7, `ожидалось не меньше 7 строк правил, получено ${first.rows}`);
assert.ok(first.title.includes("Character Archive"), `категория не определена: ${first.title}`);
const firstTotal = first.total;
assert.ok(firstTotal.min > 0, "первичная оценка должна быть больше нуля");

await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-mode='add']").click();
});
await page.waitForTimeout(300);
const add = await read();
const addTotal = add.total;
assert.ok(
  addTotal.max >= firstTotal.max,
  `добавление контента (${add.total.max}) не должно быть меньше первичного (${first.total.max})`
);

await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-mode='error']").click();
});
await page.waitForTimeout(300);
const error = await read();
assert.ok(error.total.min > 0, "исправление ошибок должно быть больше нуля");

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  root.querySelector("[data-rw-mode='first']").click();
});
await page.waitForTimeout(300);
const localized = await read();
assert.ok(
  localized.localization.min > 0,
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
  localized: localized.total
});
