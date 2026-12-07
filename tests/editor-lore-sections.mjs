import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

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

const { context, worker } = await launchExtension({
  name: "editor-lore",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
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

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) > 0;
  },
  { timeout: 8000 }
);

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

assert.equal(number(result.total), 2100, `Events lore reward must be 2100: ${result.total}`);
assert.ok(
  result.rows.some((row) => /Lore \(check list\)/i.test(row.name) && number(row.points) === 2100),
  `no lore check-list row: ${JSON.stringify(result.rows)}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor lore sections OK");
