import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "6404"; // Archon Quest with dialogue = 120 in the check list.


const apiPage = {
  id: entryId,
  name: "Unexpected Power",
  desc: "<p>Квестовая статья.</p>",
  version: "1",
  menu_name: "Archon Quests",
  modules: [
    {
      id: "139",
      name: "Диалоги",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({
            data: "<table><tbody><tr><td>Паймон: Старая реплика.</td></tr></tbody></table>"
          })
        }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "dialogue-checklist",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});


await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const lines = ["Старая реплика.", ...[1, 2, 3, 4, 5].map((index) => `Новая реплика ${index}.`)];
await setModuleHtml(
  page,
  "139",
  `<table><tbody>${lines.map((line) => `<tr><td>Паймон: ${line}</td></tr>`).join("")}</tbody></table>`
);

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) > 0;
  },
  { timeout: 8000 }
);
await page.waitForTimeout(1200);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: row.getAttribute("data-rw-min")
    }))
  };
});
console.log("RESULT", JSON.stringify(result));
const number = (value) => Number(value) || 0;

assert.equal(
  number(result.total),
  120,
  `диалоги должны браться из чек-листа (120), а не по строкам: ${result.total}`
);
assert.ok(
  result.rows.some(
    (row) => /Диалоги \(чек-лист\)|checklist/i.test(row.name) && number(row.points) === 120
  ),
  `нет строки диалогов из чек-листа: ${JSON.stringify(result.rows)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor dialogue checklist OK");
