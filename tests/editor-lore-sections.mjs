import assert from "node:assert/strict";
import { nodeContext, openEditor, panelRead, readReward, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

const entryId = "9096"; // Moon-Prayer Night, lore reward 2100.

const apiPage = {
  id: entryId,
  name: "Moon-Prayer Night",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  modules: [
    {
      id: "95",
      name: "Events",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Old event description.</p>" })
        }
      ]
    }
  ]
};

const context = nodeContext();
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

await setModuleHtml(
  page,
  "95",
  "<p>New event description with more lore text for the night of the praying moon.</p>"
);

const result = await panelRead(page);
console.log("RESULT", JSON.stringify(result));
const number = (value) => Number(value) || 0;

assert.equal(number(result.total), 2100, `Events lore reward must be 2100: ${result.total}`);
assert.ok(
  result.rows.some((row) => /Lore \(check list\)/i.test(row.name) && number(row.points) === 2100),
  `no lore check-list row: ${JSON.stringify(result.rows)}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor lore sections OK");
