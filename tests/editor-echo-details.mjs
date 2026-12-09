import assert from "node:assert/strict";
import { nodeContext, openEditor, readReward, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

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

const context = nodeContext();

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = async () => {
  const reward = await readReward(page);
  return { total: reward.original, rows: reward.rows };
};
const number = (value) => Number(value) || 0;

const before = await read();
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

await setModuleHtml(page, "10179", "<p>Новое описание испытания, добавленное писателем.</p>");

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
