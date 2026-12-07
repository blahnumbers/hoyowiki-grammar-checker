import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900402";


const apiPage = {
  id: entryId,
  name: "Тестовое эхо",
  desc: "<p>Короткое описание эха.</p>",
  version: "1",
  menu_name: "Эхо",
  modules: [
    {
      id: "10179",
      name: "Подробности",
      // Already filled: the edit changes existing content.
      components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Старое описание испытания.</p>" }) }]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-echo",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});


await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.getAttribute("data-rw-min")
      }))
    };
  });
const number = (value) => Number(value) || 0;

const before = await read();
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

await setModuleHtml(page, "10179", "<p>Новое описание испытания, добавленное писателем.</p>");

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) >= 10;
  },
  { timeout: 8000 }
);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
// The Details text already existed and was rewritten: the base edit
// reward, 10, not Challenge Information's 50 again (owner, 2026-12-06).
assert.equal(number(after.total), 10, `Подробности в Эхо: правка = 10: ${after.total}`);
assert.ok(
  after.rows.some((row) => number(row.points) === 10),
  `в награде нет строки правки за 10: ${JSON.stringify(after.rows)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor echo details OK");
