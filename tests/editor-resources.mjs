import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900005";

const table = (rows) =>
  `<table><tbody><tr><th>Материал</th><th>Кол-во</th></tr>${Array.from(
    { length: rows },
    (_, index) => `<tr><td>Предмет ${index + 1}</td><td>${index + 1}</td></tr>`
  ).join("")}</tbody></table>`;
const oldProps = `<h3>Получение</h3>${table(2)}<h3>Ковка</h3>${table(3)}`;


const apiPage = {
  id: entryId,
  name: "Материал",
  desc: "<p>Материал для возвышения.</p>",
  version: "1",
  menu_name: "Ресурсы Тейвата",
  modules: [
    {
      id: "13",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "41",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: oldProps }) }]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-resources",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);


await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
      modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
          name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
          points: row.getAttribute("data-rw-min"),
          loc: row.getAttribute("data-rw-loc-min")
        }))
      }))
    };
  });
const number = (value) => Number(value) || 0;

const confirmProps = (html) =>
  setModuleHtml(page, "41", html);
const props = (state) => state.modules.find((module) => /Подробности/.test(module.title)) || { rows: [] };
const sum = (rows, key) => rows.reduce((total, row) => total + number(row[key]), 0);

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(number(before.total), 0, `до правки награда должна быть 0: ${before.total}`);

// A second forging table: the article view's rate for it, 50 / 40.  The
// sections that were already there are not paid again.
await confirmProps(`<h3>Получение</h3>${table(2)}<h3>Ковка</h3>${table(3)}${table(2)}`);
await page.waitForTimeout(2200);
const forging = await read();
console.log("FORGING", JSON.stringify(forging));
assert.equal(sum(props(forging).rows, "points"), 50, `вторая таблица ковки = 50: ${JSON.stringify(props(forging))}`);
assert.equal(sum(props(forging).rows, "loc"), 40, `вторая таблица ковки, локализация 40: ${JSON.stringify(props(forging))}`);

// A new Usage section on top: 20 / 10 per table.
await confirmProps(
  `<h3>Получение</h3>${table(2)}<h3>Ковка</h3>${table(3)}${table(2)}<h3>Использование</h3>${table(1)}`
);
await page.waitForTimeout(2200);
const usage = await read();
console.log("USAGE", JSON.stringify(usage));
assert.equal(sum(props(usage).rows, "points"), 70, `ковка 50 + использование 20: ${JSON.stringify(props(usage))}`);
assert.equal(sum(props(usage).rows, "loc"), 50, `локализация 40 + 10: ${JSON.stringify(props(usage))}`);

// A later fix inside an existing table adds no table or row: the sections
// already paid keep their amounts and nothing new is paid.
await confirmProps(
  `<h3>Получение</h3>${table(2).replace("Предмет 1", "Предмет один")}<h3>Ковка</h3>${table(3)}${table(2)}<h3>Использование</h3>${table(1)}`
);
await page.waitForTimeout(2200);
const fix = await read();
console.log("FIX", JSON.stringify(fix));
assert.equal(number(fix.total), 70, `правка в таблице ничего не добавляет: ${JSON.stringify(fix)}`);
assert.equal(sum(props(fix).rows, "points"), 70, `строки: ковка 50 + использование 20: ${JSON.stringify(props(fix))}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor resources OK");
