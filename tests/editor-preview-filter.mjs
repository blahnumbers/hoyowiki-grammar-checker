import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900952";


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
  name: "editor-preview-filter",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);


// The "Locations" filter is set in the editor's header (not yet published).
const LOCATIONS = { place: { value_types: [{ id: "3022", mi18n_key: "filter_3022", value: "Locations" }] } };
await routeEditor(context, { draft: () => ({ ...apiPage, filter_values: LOCATIONS }), published: () => apiPage });
const { page, errors } = await openEditor(context, entryId);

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
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.getAttribute("data-rw-qty"),
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });

assert.equal((await read()).original, 0, "до правки награда должна быть 0");

await setModuleHtml(
  page,
  "72",
  '<h3>Раздел 1</h3><table><tbody><tr><td><p><custom-entry amount="0" epid="1" icon="" name="Запись 1" displaystyle="card" menuid="10"></custom-entry></p></td></tr></tbody></table>'
);

const result = await read();
console.log("PREVIEW FILTER", JSON.stringify(result));
assert.equal(
  result.original,
  20,
  `одна табличка в place-статье должна стоить 20: ${result.original}`
);
assert.equal(
  result.localization,
  10,
  `локализация одной таблички должна быть 10: ${result.localization}`
);
assert.ok(
  result.rows.some((row) => /Overview/i.test(row.name) && row.qty === "1"),
  `нет строки Overview: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("editor preview filter OK");
