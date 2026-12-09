import assert from "node:assert/strict";
import { nodeContext, openEditor, panelRead, readReward, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

const entryId = "900501";

const rows = (count) =>
  Array.from({ length: count })
    .map(
      (_, index) =>
        `<tr><td><custom-entry name="Связь ${index + 1}" epid="${index + 1}" amount="0"></custom-entry></td><td>Текст ${index + 1}.</td></tr>`
    )
    .join("");
const mentionsHtml = `<table><tbody>${rows(8)}</tbody></table>`;

const apiPage = {
  id: entryId,
  name: "Тестовая персона",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "Архив NPC",
  modules: [
    {
      id: "93",
      name: "Упоминания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
    }
  ]
};

const context = nodeContext();

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  panelRead(page);
const number = (value) => Number(value) || 0;

const before = await read();
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

// Add two links as two new rows in an already large mentions table.
const newRows = [0, 1]
  .map((index) => `<tr><td><custom-entry name="Новая связь ${index + 1}" epid="${100 + index}" amount="0"></custom-entry></td></tr>`)
  .join("");
await setModuleHtml(page, "93", `<table><tbody>${rows(8)}${newRows}</tbody></table>`);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
assert.equal(number(after.total), 10, `маленькая правка должна дать 10: ${after.total}`);
assert.ok(
  after.rows.length === 1 && number(after.rows[0].points) === 10,
  `должна быть одна строка за 10: ${JSON.stringify(after.rows)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor small links OK");
