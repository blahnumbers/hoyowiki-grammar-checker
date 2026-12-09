import assert from "node:assert/strict";
import { nodeContext, openEditor, panelRead, readReward, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

const entryId = "900913";

const mentionsHtml = `
  <table><tbody>
    <tr><td>
      <div class="custom-entry-wrapper" name="Рэйндоттир">Рэйндоттир</div>
      <div class="custom-entry-wrapper" name="Царица">Царица</div>
    </td></tr>
    <tr><td id="mention-text">Разговор о прошлом Анастасии. Рэйндоттир: Небесный порядок стёр из твоей памяти лишь третьего Сошедшего.</td></tr>
  </tbody></table>`;

const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    {
      id: "93",
      name: "Упоминания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
    }
  ]
};

const context = nodeContext();
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: errors } = await openEditor(context, entryId);

const read = () =>
  panelRead(page);

assert.equal((await read()).original, 0, "before editing the reward must be 0");

await setModuleHtml(
  page,
  "93",
  mentionsHtml.replace(/(<td id="mention-text">)[^<]*/, "$1Разговор о прошлом Анастасии был изменён.")
);

const result = await read();
console.log("MENTIONS TEXT EDIT", JSON.stringify(result));
assert.equal(result.original, 10, `a text edit inside Mentions must cost 10: ${JSON.stringify(result)}`);
assert.equal(result.localization, 10, `localization of a Mentions text edit must be 10: ${JSON.stringify(result)}`);
assert.ok(
  result.rows.some((row) => /Mentions|Упоминания/i.test(row.name) && row.points === 10),
  `the 10-point edit must be attached to Mentions: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("npc mentions edit OK");
