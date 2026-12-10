import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900951";


const apiPage = {
  id: entryId,
  name: "Крылатый пик",
  menu_name: "Definitions",
  desc: "",
  version: "1",
  modules: [
    {
      id: "72",
      name: "Сведения",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-overview-auto",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);


await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: errors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (value) => Number(value) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.getAttribute("data-rw-min"))
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.getAttribute("data-rw-name") || "",
        qty: row.getAttribute("data-rw-qty"),
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });

assert.equal((await read()).original, 0, "до правки награда должна быть 0");

// Three sections with an entry card each, and a map.
const entry = (index) =>
  `<custom-entry amount="0" epid="${index}" icon="" name="Запись ${index}" displaystyle="card" menuid="10"></custom-entry>`;
await setModuleHtml(
  page,
  "72",
  [1, 2, 3]
    .map((index) => `<h3>Раздел ${index}</h3><table><tbody><tr><td>Заголовок ${index}</td></tr><tr><td><p>${entry(index)}</p></td></tr></tbody></table>`)
    .join("") +
    '<h3>Карта</h3><table><tbody><tr><td><p><custom-map url="https://act.hoyolab.com/ys/app/interactive-map/index.html#/map/2"></custom-map></p></td></tr></tbody></table>'
);

const result = await read();
console.log("OVERVIEW AUTO", JSON.stringify(result));
assert.equal(
  result.original,
  80,
  `три записи и карта должны дать 80: ${result.original}`
);
assert.equal(
  result.localization,
  40,
  `локализация четырёх строк должна быть 40: ${result.localization}`
);
assert.ok(
  result.rows.some((row) => /Overview/i.test(row.name) && row.qty === "4"),
  `нет строки Overview с количеством 4: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

const header = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const card = root?.querySelector(".hwgc-rw-mod");
  return {
    head: (card?.querySelector(".hwgc-rw-mod-title")?.innerText || "").trim(),
    lines: card ? [...card.children].map((child) => child.className) : []
  };
});
assert.equal(
  header.head,
  "Сведения",
  `в заголовке модуля не должно быть изменений: ${header.head}`
);
// The card is its head and its rows: no change summary in between.
assert.deepEqual(
  [...new Set(header.lines)],
  ["hwgc-rw-mod-head", "hwgc-rw-rule"],
  `лишние строки в карточке: ${JSON.stringify(header.lines)}`
);

await context.close();
console.log("editor overview auto OK");
