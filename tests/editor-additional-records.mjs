// Additional Information (the Abstract's "Дополнительно" block, the
// textual_research module) in the editor: two records added over the
// published one pay 2 × 30 = 60 — also when they come from loading a
// rejected version, which is the writer's own unpaid work (owner,
// 2026-12-07: always published -> new).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor, setModuleData } from "./helpers/editor-page.mjs";
import { textualResearchData } from "./helpers/page-api.mjs";

const entryId = "900706";
const records = (count) => Array.from({ length: count }, (_, index) => [`Запись ${index + 1}`, `Описание записи ${index + 1}.`]);
const articlePage = {
  name: "Тестовая статья",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "NPC Archive",
  modules: [{ id: "27", name: "Дополнительно", components: [{ component_id: "textual_research", data: textualResearchData(records(1)) }] }]
};

const { context } = await launchExtension({
  name: "editor-additional-records",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => articlePage, published: () => articlePage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const before = await readReward(page);
assert.equal(before.original, 0, `before the import the reward must be 0: ${JSON.stringify(before.rows)}`);

await setModuleData(page, "27", "textual_research", JSON.parse(textualResearchData(records(3))));
const after = await page.evaluate(() =>
  [...document.querySelector("#hwgc-root").shadowRoot.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
    name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
    qty: row.getAttribute("data-rw-qty"),
    points: Number(row.getAttribute("data-rw-min")) || 0
  }))
);
console.log("AFTER", JSON.stringify(after));
const additional = after.find((row) => /Additional Information/i.test(row.name));
assert.ok(additional, `Additional Information row is missing: ${JSON.stringify(after)}`);
assert.equal(additional.qty, "2", `two new records must be counted: ${JSON.stringify(additional)}`);
assert.equal(additional.points, 60, `2 × 30 = 60: ${JSON.stringify(additional)}`);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor additional records OK");
